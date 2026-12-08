import type { ChatConnectionStatus, ChatTransport } from "../features/chat/transport"
import { createEmitter } from "../features/chat/transport"
import { registerLocalAttachmentUrl } from "../features/chat/api"
import type {
  Announcement,
  AnnouncementReceipts,
  ChatAttachmentMeta,
  ChatMessage,
  ConversationSummary,
} from "../features/chat/types"
import type { UserRecord } from "../features/users/types"
import { ApiError } from "../lib/api/types"
import { db } from "./db"
import type { Query } from "../lib/api/types"
import type { Route } from "./transport"

/**
 * In-browser chat: conversations and messages in memory, and a transport that reports a
 * connected hub. The app therefore works with no backend at all.
 */

const now = () => new Date().toISOString()

const me = (): UserRecord =>
  db.accounts.find((account) => account.id === db.session.userId) ?? db.accounts[0]

const peer = (user: UserRecord) => ({
  id: user.id,
  fullName: user.fullName,
  role: user.role,
  initials: user.initials,
})

const online = new Set(db.accounts.map((account) => account.id))

const conversations: ConversationSummary[] = []
const messages: ChatMessage[] = []
const announcements: Announcement[] = []
const announcementReadBy = new Map<string, Set<string>>()
const attachments = new Map<string, ChatAttachmentMeta>()
const purgeJobs = new Map<string, { jobId: string; status: string; filesTotal: number; filesDone: number; bytesFreed: number }>()

function seed() {
  if (conversations.length > 0) return
  const admin = db.accounts[0]
  const sales = db.accounts[1]
  const conversationId = "conv-seed-1"
  conversations.push({
    id: conversationId,
    peer: peer(sales),
    lastSeq: 2,
    lastMessage: { seq: 2, kind: "text", preview: "The offer for Cairo was sent.", senderId: sales.id, createdAt: now() },
    unreadCount: 1,
    myReadSeq: 1,
    peerDeliveredSeq: 2,
    peerReadSeq: 1,
    lastMessageAt: now(),
  })
  messages.push(
    {
      id: "msg-seed-1", conversationId, seq: 1, senderId: admin.id,
      clientMessageId: "client-seed-1", kind: "text",
      body: "Good morning! Did the customer confirm the quantities?",
      createdAt: now(), deliveredAt: now(), readAt: now(),
    },
    {
      id: "msg-seed-2", conversationId, seq: 2, senderId: sales.id,
      clientMessageId: "client-seed-2", kind: "text",
      body: "The offer for Cairo was sent.", createdAt: now(), deliveredAt: now(),
      offers: db.offers[0]
        ? [{ id: db.offers[0].id, reference: db.offers[0].reference, customerName: db.offers[0].customerName }]
        : [],
    },
  )
  announcements.push({
    id: "ann-seed-1",
    author: peer(admin),
    body: "Reminder: the new offer template is available in Settings.",
    createdAt: now(),
    readAt: null,
  })
  announcementReadBy.set("ann-seed-1", new Set())
}

const conversationFor = (id: string) => {
  seed()
  const conversation = conversations.find((item) => item.id === id)
  if (!conversation) throw new ApiError("chat.conversation_not_found", 404)
  return conversation
}

const userById = (id: string) => db.accounts.find((account) => account.id === id)

function summaryFor(conversation: ConversationSummary): ConversationSummary {
  const last = [...messages].filter((m) => m.conversationId === conversation.id).sort((a, b) => b.seq - a.seq)[0]
  return {
    ...conversation,
    lastSeq: last?.seq ?? conversation.lastSeq,
    lastMessage: last
      ? { seq: last.seq, kind: last.kind, preview: last.body ?? "", senderId: last.senderId, createdAt: last.createdAt }
      : conversation.lastMessage,
    lastMessageAt: last?.createdAt ?? conversation.lastMessageAt,
  }
}

function send(body: unknown): { message: ChatMessage; conversation: ConversationSummary } {
  seed()
  const input = body as {
    conversationId?: string
    recipientUserId?: string
    clientMessageId: string
    kind: "text" | "image" | "document"
    body?: string
    attachmentId?: string
    offerIds?: string[]
  }
  const sender = me()
  // Same rule as the real API, so the mock cannot hide a bad request.
  if (Boolean(input.conversationId) === Boolean(input.recipientUserId)) {
    throw new ApiError("Provide exactly one of conversationId or recipientUserId.", 400)
  }

  const existing = messages.find(
    (message) => message.senderId === sender.id && message.clientMessageId === input.clientMessageId,
  )
  let conversation = input.conversationId
    ? conversationFor(input.conversationId)
    : conversations.find((item) => item.peer.id === input.recipientUserId)
  if (existing && conversation) {
    return { message: existing, conversation: summaryFor(conversation) }
  }

  if (!conversation) {
    const recipient = userById(input.recipientUserId ?? "")
    if (!recipient) throw new ApiError("chat.recipient_not_found", 404)
    conversation = {
      id: `conv-${Date.now()}`,
      peer: peer(recipient),
      lastSeq: 0,
      lastMessage: null,
      unreadCount: 0,
      myReadSeq: 0,
      peerDeliveredSeq: 0,
      peerReadSeq: 0,
      lastMessageAt: now(),
    }
    conversations.unshift(conversation)
  }

  const message: ChatMessage = {
    id: `msg-${Date.now()}`,
    conversationId: conversation.id,
    seq: conversation.lastSeq + 1,
    senderId: sender.id,
    clientMessageId: input.clientMessageId,
    kind: input.kind,
    body: input.body ?? null,
    attachment: input.attachmentId ? attachments.get(input.attachmentId) ?? null : null,
    offers: (input.offerIds ?? []).flatMap((id) => {
      const offer = db.offers.find((item) => item.id === id)
      return offer
        ? [{ id: offer.id, reference: offer.reference, customerName: offer.customerName }]
        : []
    }),
    createdAt: now(),
  }
  messages.push(message)
  const updated = summaryFor(conversation)
  Object.assign(conversation, updated, { myReadSeq: message.seq })
  return { message, conversation: summaryFor(conversation) }
}

export const chatRoutes: Route[] = [
  {
    method: "GET",
    segments: ["chat", "users", "search"],
    handle: ({ query }: { query: Query }) => {
      const term = String(query.q ?? "").trim().toLowerCase()
      if (term.length < 2) return []
      return db.accounts
        .filter((account) => account.isActive && account.id !== me().id)
        .filter((account) => account.fullName.toLowerCase().includes(term))
        .sort((a, b) => a.fullName.localeCompare(b.fullName))
        .slice(0, Number(query.limit ?? 20))
        .map((account) => ({ ...peer(account), online: online.has(account.id) }))
    },
  },
  {
    method: "GET",
    segments: ["chat", "conversations"],
    handle: () => {
      seed()
      return conversations.map(summaryFor)
    },
  },
  {
    method: "GET",
    segments: ["chat", "conversations", ":id", "messages"],
    handle: ({ params, query }: { params: string[]; query: Query }) => {
      conversationFor(params[0])
      const limit = Number(query.limit ?? 30)
      const all = messages.filter((m) => m.conversationId === params[0]).sort((a, b) => a.seq - b.seq)
      const before = query.before ? Number(query.before) : undefined
      const after = query.after ? Number(query.after) : undefined
      let page = all
      if (before !== undefined) page = all.filter((m) => m.seq < before)
      else if (after !== undefined) page = all.filter((m) => m.seq > after)
      const hasMore = page.length > limit
      page = hasMore ? (before !== undefined ? page.slice(-limit) : page.slice(0, limit)) : page
      return { items: page, hasMore }
    },
  },
  { method: "POST", segments: ["chat", "messages"], handle: ({ body }: { body: unknown }) => send(body) },
  {
    method: "POST",
    segments: ["chat", "conversations", ":id", "delivered"],
    handle: ({ params, body }: { params: string[]; body: unknown }) => {
      const conversation = conversationFor(params[0])
      const seq = Number((body as { seq?: number })?.seq ?? 0)
      for (const message of messages) {
        if (message.conversationId === conversation.id && message.seq <= seq && message.senderId !== me().id) {
          message.deliveredAt ??= now()
        }
      }
      conversation.peerDeliveredSeq = Math.max(conversation.peerDeliveredSeq, seq)
      return null
    },
  },
  {
    method: "POST",
    segments: ["chat", "conversations", ":id", "read"],
    handle: ({ params, body }: { params: string[]; body: unknown }) => {
      const conversation = conversationFor(params[0])
      const seq = Number((body as { seq?: number })?.seq ?? 0)
      for (const message of messages) {
        if (message.conversationId === conversation.id && message.seq <= seq && message.senderId !== me().id) {
          message.deliveredAt ??= now()
          message.readAt ??= now()
        }
      }
      conversation.peerReadSeq = Math.max(conversation.peerReadSeq, seq)
      conversation.unreadCount = 0
      conversation.myReadSeq = Math.max(conversation.myReadSeq, seq)
      return null
    },
  },
  { method: "GET", segments: ["chat", "presence"], handle: () => ({ onlineUserIds: [...online] }) },
  {
    method: "POST",
    segments: ["chat", "attachments"],
    handle: ({ body }: { body: unknown }) => {
      const form = body as FormData
      const file = form.get("file")
      const meta: ChatAttachmentMeta = {
        id: `att-${Date.now()}`,
        fileName: file instanceof File ? file.name : "file",
        contentType: file instanceof File ? file.type : "application/octet-stream",
        sizeBytes: file instanceof File ? file.size : 0,
        kind: file instanceof File && file.type.startsWith("image/") ? "image" : "document",
        hasThumbnail: false,
        purged: false,
      }
      if (file instanceof File) registerLocalAttachmentUrl(meta.id, URL.createObjectURL(file))
      attachments.set(meta.id, meta)
      return meta
    },
  },
  {
    method: "GET",
    segments: ["chat", "announcements"],
    handle: () => {
      seed()
      const unread = announcements.filter((a) => !a.readAt).length
      return { items: announcements, unreadCount: unread }
    },
  },
  {
    method: "POST",
    segments: ["chat", "announcements", "read"],
    handle: ({ body }: { body: unknown }) => {
      const ids = (body as { ids?: string[] }).ids
      const at = now()
      for (const announcement of announcements) {
        if (!ids || ids.includes(announcement.id)) announcement.readAt ??= at
      }
      return null
    },
  },
  {
    method: "POST",
    segments: ["chat", "announcements"],
    handle: ({ body }: { body: unknown }) => {
      seed()
      const input = body as { body: string; attachmentId?: string }
      const announcement: Announcement = {
        id: `ann-${Date.now()}`,
        author: peer(me()),
        body: input.body,
        attachment: input.attachmentId ? attachments.get(input.attachmentId) ?? null : null,
        createdAt: now(),
        readAt: now(),
      }
      announcements.unshift(announcement)
      announcementReadBy.set(announcement.id, new Set())
      return announcement
    },
  },
  {
    method: "GET",
    segments: ["chat", "announcements", ":id", "receipts"],
    handle: ({ params }: { params: string[] }): AnnouncementReceipts => {
      const read = announcementReadBy.get(params[0]) ?? new Set()
      const users = db.accounts.map((account) => ({
        id: account.id,
        fullName: account.fullName,
        deliveredAt: now(),
        readAt: read.has(account.id) ? now() : null,
      }))
      return {
        total: users.length,
        delivered: users.length,
        read: users.filter((user) => user.readAt).length,
        users,
      }
    },
  },
  {
    method: "GET",
    segments: ["chat", "admin", "storage"],
    handle: () => ({
      totalFiles: attachments.size + 12,
      totalBytes: [...attachments.values()].reduce((sum, item) => sum + item.sizeBytes, 0) + 48_000_000,
      diskFreeBytes: 220 * 1024 * 1024 * 1024,
      diskTotalBytes: 512 * 1024 * 1024 * 1024,
      byAge: [
        { label: ">30d", files: 8, bytes: 30_000_000 },
        { label: ">90d", files: 4, bytes: 18_000_000 },
        { label: ">180d", files: 2, bytes: 8_000_000 },
        { label: ">365d", files: 0, bytes: 0 },
      ],
      byKind: {
        image: { files: 9, bytes: 40_000_000 },
        document: { files: 3, bytes: 8_000_000 },
      },
    }),
  },
  {
    method: "POST",
    segments: ["chat", "admin", "storage", "purge", "preview"],
    handle: ({ body }: { body: unknown }) => {
      const days = Number((body as { olderThanDays?: number }).olderThanDays ?? 30)
      return { files: Math.min(12, Math.max(0, Math.floor(days / 10))), bytes: Math.floor(days / 10) * 2_500_000 }
    },
  },
  {
    method: "POST",
    segments: ["chat", "admin", "storage", "purge"],
    handle: ({ body }: { body: unknown }) => {
      const days = Number((body as { olderThanDays?: number }).olderThanDays ?? 30)
      const job = {
        jobId: `purge-${Date.now()}`,
        status: "running",
        filesTotal: Math.min(12, Math.max(0, Math.floor(days / 10))),
        filesDone: 0,
        bytesFreed: 0,
      }
      purgeJobs.set(job.jobId, job)
      return job
    },
  },
  {
    method: "GET",
    segments: ["chat", "admin", "storage", "purge", ":jobId"],
    handle: ({ params }: { params: string[] }) => {
      const job = purgeJobs.get(params[0])
      if (!job) throw new ApiError("The job was not found.", 404)
      job.filesDone = Math.min(job.filesTotal, job.filesDone + 3)
      job.bytesFreed += 7_500_000
      if (job.filesDone >= job.filesTotal) job.status = "completed"
      return job
    },
  },
]

/** A fake hub that reports "connected" and accepts the client calls silently. */
export function createMockChatTransport(): ChatTransport {
  const emitter = createEmitter()
  const statusHandlers = new Set<(status: ChatConnectionStatus) => void>()
  let status: ChatConnectionStatus = "idle"

  const setStatus = (next: ChatConnectionStatus) => {
    status = next
    for (const handler of statusHandlers) handler(next)
  }

  return {
    async start() {
      setStatus("connected")
    },
    async stop() {
      setStatus("idle")
    },
    on: emitter.on,
    onStatus(handler) {
      statusHandlers.add(handler)
      return () => statusHandlers.delete(handler)
    },
    onReconnected() {
      return () => {}
    },
    async invoke() {},
    getStatus: () => status,
  }
}
