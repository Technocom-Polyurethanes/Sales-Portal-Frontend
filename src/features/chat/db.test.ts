import "fake-indexeddb/auto"

import { afterEach, describe, expect, it } from "vitest"

import {
  MAX_MESSAGES_PER_CONVERSATION,
  cacheConversations,
  cacheMessages,
  chatDbName,
  conversationMessages,
  openChatDb,
  readConversations,
  readDraft,
  saveDraft,
  wipeChatDb,
} from "./db"
import type { ChatMessage, ConversationSummary } from "./types"

const message = (conversationId: string, seq: number, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id: `${conversationId}-${seq}`,
  conversationId,
  seq,
  senderId: "me",
  clientMessageId: `client-${seq}`,
  kind: "text",
  body: `message ${seq}`,
  createdAt: new Date().toISOString(),
  ...extra,
})

const summary = (id: string): ConversationSummary => ({
  id,
  peer: { id: "peer", fullName: "Peer User", role: "Sales", initials: "PU" },
  lastSeq: 1,
  lastMessage: null,
  unreadCount: 0,
  myReadSeq: 0,
  peerDeliveredSeq: 0,
  peerReadSeq: 0,
  lastMessageAt: new Date().toISOString(),
})

const open = new Set<string>()
const opened: Awaited<ReturnType<typeof openChatDb>>[] = []

async function dbFor(userId: string) {
  const db = await openChatDb(userId)
  opened.push(db)
  open.add(userId)
  return db
}

afterEach(async () => {
  for (const db of opened.splice(0)) db.close()
  for (const userId of [...open]) {
    await wipeChatDb(userId)
    open.delete(userId)
  }
})

describe("chat IndexedDB", () => {
  it("is one database per user and deleted on logout", async () => {
    const first = await dbFor("user-a")
    await cacheConversations(first, [summary("c1")])
    expect(await readConversations(first)).toHaveLength(1)

    const second = await dbFor("user-b")
    expect(await readConversations(second)).toHaveLength(0)

    first.close()
    opened.splice(opened.indexOf(first), 1)
    await wipeChatDb("user-a")
    open.delete("user-a")

    const recreated = await dbFor("user-a")
    expect(await readConversations(recreated)).toHaveLength(0)
    expect(chatDbName("user-a")).toBe("technocom-chat-user-a")
  })

  it("merges by seq, keeps newer receipt data and caps the cache", async () => {
    const db = await dbFor("user-c")
    await cacheMessages(db, "c1", [message("c1", 1), message("c1", 2)])

    // The same seq again: a receipt arrived later and must not be lost.
    await cacheMessages(db, "c1", [
      { ...message("c1", 1), body: "edited?", deliveredAt: "2026-12-01T10:00:00Z" },
    ])
    const merged = await conversationMessages(db, "c1")
    expect(merged).toHaveLength(2)
    expect(merged[0].deliveredAt).toBe("2026-12-01T10:00:00Z")

    const many = Array.from({ length: MAX_MESSAGES_PER_CONVERSATION + 20 }, (_, index) =>
      message("c1", index + 10),
    )
    await cacheMessages(db, "c1", many)
    const trimmed = await conversationMessages(db, "c1")
    expect(trimmed).toHaveLength(MAX_MESSAGES_PER_CONVERSATION)
    // The oldest were dropped; the newest is kept.
    expect(trimmed[trimmed.length - 1].seq).toBe(MAX_MESSAGES_PER_CONVERSATION + 29)
    expect(trimmed[0].seq).toBe(30)
  })

  it("stores drafts per conversation and deletes empty ones", async () => {
    const db = await dbFor("user-d")
    await saveDraft(db, "c1", "half typed")
    expect(await readDraft(db, "c1")).toBe("half typed")

    await saveDraft(db, "c1", "")
    expect(await readDraft(db, "c1")).toBe("")
  })
})
