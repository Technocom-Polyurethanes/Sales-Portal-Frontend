import { describe, expect, it } from "vitest"

import type { OutboxItem } from "./db"
import {
  applyReceipt,
  classifyStatus,
  decideRetry,
  hasBlockedBehind,
  highestSeq,
  nextSendable,
} from "./outbox"
import { mergePresence } from "./presence"
import { accessTokenFactory, nextRetryDelay } from "./transport"

const item = (overrides: Partial<OutboxItem>): OutboxItem => ({
  id: overrides.id ?? "1",
  clientMessageId: overrides.clientMessageId ?? "c1",
  conversationId: "conv",
  kind: "text",
  body: "hi",
  state: "queued",
  attempts: 0,
  createdAt: overrides.createdAt ?? "2026-12-01T10:00:00Z",
  ...overrides,
})

describe("outbox rules", () => {
  it("classifies API statuses", () => {
    expect(classifyStatus(0)).toBe("network")
    expect(classifyStatus(500)).toBe("network")
    expect(classifyStatus(429)).toBe("rate-limited")
    expect(classifyStatus(400)).toBe("validation")
    expect(classifyStatus(415)).toBe("validation")
    expect(classifyStatus(404)).toBe("validation")
  })

  it("retries network failures with backoff, then waits for online", () => {
    expect(decideRetry(1, "network")).toEqual({ action: "retry", delayMs: 2000 })
    expect(decideRetry(2, "network")).toEqual({ action: "retry", delayMs: 5000 })
    expect(decideRetry(3, "network")).toEqual({ action: "retry", delayMs: 15000 })
    expect(decideRetry(4, "network")).toEqual({ action: "wait-online" })
  })

  it("never auto-retries validation errors", () => {
    expect(decideRetry(1, "validation")).toEqual({ action: "fail" })
  })

  it("honors Retry-After once for 429, then gives up", () => {
    expect(decideRetry(1, "rate-limited", 30_000)).toEqual({ action: "retry", delayMs: 30_000 })
    expect(decideRetry(2, "rate-limited", 30_000)).toEqual({ action: "fail" })
    expect(decideRetry(1, "rate-limited")).toEqual({ action: "fail" })
  })

  it("keeps per-conversation order: a later message never overtakes an earlier one", () => {
    const later = item({ id: "2", createdAt: "2026-12-01T10:01:00Z" })
    const earlier = item({ id: "1", createdAt: "2026-12-01T10:00:00Z" })
    expect(nextSendable([later, earlier], "conv")?.id).toBe("1")
    expect(hasBlockedBehind([later, earlier], earlier)).toBe(true)
    expect(hasBlockedBehind([later, earlier], later)).toBe(false)
  })

  it("stamps receipts only up to the range and read implies delivered", () => {
    const messages = [
      { seq: 1, deliveredAt: null, readAt: null },
      { seq: 2, deliveredAt: null, readAt: null },
      { seq: 3, deliveredAt: null, readAt: null },
    ]
    const delivered = applyReceipt(messages, 2, "delivered", "at-1")
    expect(delivered.map((m) => m.deliveredAt)).toEqual(["at-1", "at-1", null])
    expect(delivered.every((m) => m.readAt === null)).toBe(true)

    const read = applyReceipt(delivered, 2, "read", "at-2")
    expect(read.map((m) => m.readAt)).toEqual(["at-2", "at-2", null])
    expect(read.map((m) => m.deliveredAt)).toEqual(["at-1", "at-1", null])

    // Repeating an older range never clears a newer stamp.
    const repeated = applyReceipt(read, 1, "read", "at-3")
    expect(repeated[0].readAt).toBe("at-2")
  })

  it("stamps only own messages when a predicate is given", () => {
    const messages = [
      { seq: 1, senderId: "me", deliveredAt: null, readAt: null },
      { seq: 2, senderId: "peer", deliveredAt: null, readAt: null },
    ]
    const read = applyReceipt(messages, 2, "read", "at", (m) => m.senderId === "me")
    expect(read[0].readAt).toBe("at")
    expect(read[1].readAt).toBeNull()
    expect(read[1].deliveredAt).toBeNull()
  })

  it("reports the highest seq for an Ack", () => {
    expect(highestSeq([{ seq: 3 }, { seq: 9 }, { seq: 1 }])).toBe(9)
    expect(highestSeq([])).toBe(0)
  })
})

describe("presence and transport helpers", () => {
  it("merges presence without duplicates", () => {
    expect(mergePresence([], "u1", true)).toEqual(["u1"])
    expect(mergePresence(["u1"], "u1", true)).toEqual(["u1"])
    expect(mergePresence(["u1", "u2"], "u1", false)).toEqual(["u2"])
    expect(mergePresence(["u2"], "u1", false)).toEqual(["u2"])
  })

  it("reconnects at 0, 2, 5, 10, 30 and then every 30 seconds", () => {
    expect([0, 1, 2, 3, 4, 5, 99].map(nextRetryDelay)).toEqual([0, 2000, 5000, 10000, 30000, 30000, 30000])
  })

  it("always gives SignalR the current token (refresh is picked up on reconnect)", () => {
    let token: string | null = "first"
    const factory = accessTokenFactory(() => token)
    expect(factory()).toBe("first")
    token = "refreshed"
    expect(factory()).toBe("refreshed")
    token = null
    expect(factory()).toBe("")
  })
})
