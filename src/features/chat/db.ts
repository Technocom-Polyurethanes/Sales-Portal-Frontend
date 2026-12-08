import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from "idb"

import type { ChatMessage, ConversationSummary } from "./types"

/**
 * Offline cache, one database per user id (`technocom-chat-<userId>`) so nothing can leak
 * between accounts on a shared computer: it is deleted on logout and on account switch.
 */

export const MAX_MESSAGES_PER_CONVERSATION = 200

export type Draft = { conversationId: string; text: string; updatedAt: string }

export type OutboxItem = {
  id: string
  clientMessageId: string
  conversationId?: string
  recipientUserId?: string
  kind: "text" | "image" | "document"
  body?: string
  attachmentId?: string
  /** Offers mentioned, with their labels for the optimistic bubble. */
  offerIds?: string[]
  offerLabels?: { id: string; reference: string }[]
  localFile?: { name: string; type: string; size: number }
  state: "queued" | "uploading" | "sending" | "sent" | "delivered" | "read" | "failed"
  attempts: number
  uploadProgress?: number
  errorCode?: string
  errorMessage?: string
  createdAt: string
}

export type Meta = { key: string; value: string }

interface ChatDB extends DBSchema {
  conversations: { key: string; value: ConversationSummary }
  messages: {
    key: [string, number]
    value: ChatMessage
    indexes: { byConversation: string }
  }
  outbox: { key: string; value: OutboxItem }
  drafts: { key: string; value: Draft }
  meta: { key: string; value: Meta }
}

export type ChatDatabase = IDBPDatabase<ChatDB>

export function chatDbName(userId: string): string {
  return `technocom-chat-${userId}`
}

export async function openChatDb(userId: string): Promise<ChatDatabase> {
  return openDB<ChatDB>(chatDbName(userId), 1, {
    upgrade(db) {
      db.createObjectStore("conversations", { keyPath: "id" })
      const messages = db.createObjectStore("messages", { keyPath: ["conversationId", "seq"] })
      messages.createIndex("byConversation", "conversationId")
      db.createObjectStore("outbox", { keyPath: "id" })
      db.createObjectStore("drafts", { keyPath: "conversationId" })
      db.createObjectStore("meta", { keyPath: "key" })
    },
  })
}

/** Deletes the whole database. Called on logout and before switching account. */
export async function wipeChatDb(userId: string): Promise<void> {
  await deleteDB(chatDbName(userId))
}

// ------------------------------------------------------------------ cache helpers

export async function cacheConversations(
  db: ChatDatabase,
  conversations: ConversationSummary[],
): Promise<void> {
  const tx = db.transaction("conversations", "readwrite")
  await Promise.all([
    ...conversations.map((conversation) => tx.store.put(conversation)),
    tx.done,
  ])
}

export async function readConversations(db: ChatDatabase): Promise<ConversationSummary[]> {
  const all = await db.getAll("conversations")
  return all.sort((a, b) => (b.lastMessageAt ?? "").localeCompare(a.lastMessageAt ?? ""))
}

export function conversationMessages(
  db: ChatDatabase,
  conversationId: string,
): Promise<ChatMessage[]> {
  return db.getAllFromIndex("messages", "byConversation", conversationId)
}

/** Merges by seq, keeps the newest receipt data and caps the cache at 200. */
export function mergeMessages(
  base: ChatMessage[],
  incoming: ChatMessage[],
  trim: "oldest" | "newest" = "oldest",
): ChatMessage[] {
  const bySeq = new Map(base.map((message) => [message.seq, message]))
  for (const message of incoming) {
    const previous = bySeq.get(message.seq)
    bySeq.set(
      message.seq,
      previous
        ? {
            ...previous,
            ...message,
            // A page fetched before a receipt must not clear the tick that arrived after it.
            deliveredAt: message.deliveredAt ?? previous.deliveredAt,
            readAt: message.readAt ?? previous.readAt,
            attachment: message.attachment ?? previous.attachment,
          }
        : message,
    )
  }

  const merged = [...bySeq.values()].sort((a, b) => a.seq - b.seq)
  const overflow = Math.max(0, merged.length - MAX_MESSAGES_PER_CONVERSATION)
  if (overflow === 0) return merged
  return trim === "newest"
    ? merged.slice(0, MAX_MESSAGES_PER_CONVERSATION)
    : merged.slice(overflow)
}

/** Writes of one conversation run one at a time: a read-modify-write must not interleave. */
const writeChains = new Map<string, Promise<unknown>>()

function serialized<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = writeChains.get(key) ?? Promise.resolve()
  const next = previous.then(task, task)
  writeChains.set(
    key,
    next.catch(() => {}),
  )
  return next
}

/** Merges by seq and keeps the newest {@link MAX_MESSAGES_PER_CONVERSATION}. */
export function cacheMessages(
  db: ChatDatabase,
  conversationId: string,
  incoming: ChatMessage[],
  options: { trim?: "oldest" | "newest" } = {},
): Promise<ChatMessage[]> {
  return serialized(conversationId, async () => {
    const existing = await conversationMessages(db, conversationId)
    const kept = mergeMessages(existing, incoming, options.trim)
    const keptSeqs = new Set(kept.map((message) => message.seq))
    const removed = existing.filter((message) => !keptSeqs.has(message.seq))

    const tx = db.transaction("messages", "readwrite")
    await Promise.all([
      ...removed.map((message) => tx.store.delete([conversationId, message.seq])),
      ...kept.map((message) => tx.store.put(message)),
      tx.done,
    ])

    return kept
  })
}

export async function readOutbox(db: ChatDatabase): Promise<OutboxItem[]> {
  const all = await db.getAll("outbox")
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export async function saveOutboxItem(db: ChatDatabase, item: OutboxItem): Promise<void> {
  await db.put("outbox", item)
}

export async function removeOutboxItem(db: ChatDatabase, id: string): Promise<void> {
  await db.delete("outbox", id)
}

export async function readDraft(db: ChatDatabase, conversationId: string): Promise<string> {
  return (await db.get("drafts", conversationId))?.text ?? ""
}

export async function saveDraft(
  db: ChatDatabase,
  conversationId: string,
  text: string,
): Promise<void> {
  if (text.length === 0) {
    await db.delete("drafts", conversationId)
    return
  }
  await db.put("drafts", {
    conversationId,
    text,
    updatedAt: new Date().toISOString(),
  })
}

export async function readMeta(db: ChatDatabase, key: string): Promise<string | undefined> {
  return (await db.get("meta", key))?.value
}

export async function writeMeta(db: ChatDatabase, key: string, value: string): Promise<void> {
  await db.put("meta", { key, value })
}
