import { describe, expect, it } from "vitest"

import { planReconcile } from "./sync"
import type { ConversationSummary } from "./types"

const conversation = (overrides: Partial<ConversationSummary>): ConversationSummary => ({
  id: "c1",
  peer: { id: "peer", fullName: "Peer", role: "Sales", initials: "P" },
  lastSeq: 5,
  lastMessage: null,
  unreadCount: 0,
  myReadSeq: 3,
  peerDeliveredSeq: 4,
  peerReadSeq: 2,
  lastMessageAt: "2026-12-01T10:00:00Z",
  ...overrides,
})

describe("reconnect reconciliation", () => {
  it("fetches the gap after the cached seq, catches up ticks and acks", () => {
    const plan = planReconcile(
      { lastSeq: { c1: 3 }, ackedSeq: { c1: 2 } },
      [conversation({})],
    )

    expect(plan.flushOutbox).toBe(true)
    expect(plan.fetchAnnouncements).toBe(true)
    expect(plan.gaps).toEqual([{ conversationId: "c1", after: 3 }])
    expect(plan.receipts).toEqual([
      { conversationId: "c1", kind: "delivered", upToSeq: 4 },
      { conversationId: "c1", kind: "read", upToSeq: 2 },
    ])
    expect(plan.acks).toEqual([{ conversationId: "c1", seq: 3 }])
  })

  it("loads the latest page when nothing is cached", () => {
    const plan = planReconcile({ lastSeq: {}, ackedSeq: {} }, [conversation({})])
    expect(plan.gaps).toEqual([{ conversationId: "c1", after: 0 }])
    expect(plan.acks).toEqual([])
  })

  it("does nothing for a conversation that is already up to date", () => {
    const plan = planReconcile(
      { lastSeq: { c1: 5 }, ackedSeq: { c1: 5 } },
      [conversation({ peerDeliveredSeq: 0, peerReadSeq: 0 })],
    )
    expect(plan.gaps).toEqual([])
    expect(plan.receipts).toEqual([])
    expect(plan.acks).toEqual([])
  })

  it("keeps the server summaries for the caller to cache", () => {
    const server = [conversation({ id: "c1" }), conversation({ id: "c2" })]
    const plan = planReconcile({ lastSeq: {}, ackedSeq: {} }, server)
    expect(plan.conversations).toBe(server)
  })
})
