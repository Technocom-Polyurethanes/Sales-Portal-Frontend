/** The chat contract. Field names match the backend DTOs exactly (see the backend PR). */

export type ChatPeer = {
  id: string
  fullName: string
  role: string
  initials: string
}

export type ChatUserSearchResult = ChatPeer & { online: boolean }

export type ChatLastMessage = {
  seq: number
  kind: ChatMessageKind
  preview: string
  senderId: string
  createdAt: string
}

export type ConversationSummary = {
  id: string
  peer: ChatPeer
  lastSeq: number
  lastMessage: ChatLastMessage | null
  unreadCount: number
  myReadSeq: number
  peerDeliveredSeq: number
  peerReadSeq: number
  lastMessageAt: string | null
}

export type ChatMessageKind = "text" | "image" | "document"

export type ChatAttachmentMeta = {
  id: string
  fileName: string
  contentType: string
  sizeBytes: number
  kind: "image" | "document"
  width?: number | null
  height?: number | null
  hasThumbnail: boolean
  purged: boolean
}

/** An offer mentioned by a message: a chip that links to /offers/{id}. */
export type ChatMessageOffer = {
  id: string
  reference: string
  customerName: string
}

export type ChatMessage = {
  id: string
  conversationId: string
  seq: number
  senderId: string
  clientMessageId: string
  kind: ChatMessageKind
  body?: string | null
  attachment?: ChatAttachmentMeta | null
  offers?: ChatMessageOffer[]
  createdAt: string
  deliveredAt?: string | null
  readAt?: string | null
}

export type MessagesPage = {
  items: ChatMessage[]
  hasMore: boolean
}

export type SendMessageRequest = {
  conversationId?: string
  recipientUserId?: string
  clientMessageId: string
  kind: ChatMessageKind
  body?: string
  attachmentId?: string
  offerIds?: string[]
}

export type SendMessageResponse = {
  message: ChatMessage
  conversation: ConversationSummary
}

export type Announcement = {
  id: string
  author: ChatPeer
  body: string
  attachment?: ChatAttachmentMeta | null
  createdAt: string
  readAt?: string | null
}

export type AnnouncementList = {
  items: Announcement[]
  unreadCount: number
}

export type AnnouncementReceiptUser = {
  id: string
  fullName: string
  deliveredAt: string | null
  readAt: string | null
}

export type AnnouncementReceipts = {
  total: number
  delivered: number
  read: number
  users: AnnouncementReceiptUser[]
}

export type ChatStorageStats = {
  totalFiles: number
  totalBytes: number
  diskFreeBytes: number
  diskTotalBytes: number
  byAge: { label: string; files: number; bytes: number }[]
  byKind: {
    image: { files: number; bytes: number }
    document: { files: number; bytes: number }
  }
}

export type ChatPurgeCriteria = {
  olderThanDays: number
  kinds?: ("image" | "document")[]
  minSizeBytes?: number
  scopes: ("chat" | "announcement")[]
}

export type ChatPurgePreview = { files: number; bytes: number }

export type ChatPurgeJob = {
  jobId: string
  status: "queued" | "running" | "completed" | "failed"
  filesTotal: number
  filesDone: number
  bytesFreed: number
  error?: string | null
}

/** Hub -> client events. */
export type ChatHubEvents = {
  MessageCreated: { message: ChatMessage; conversation: ConversationSummary }
  Receipt: {
    conversationId: string
    userId: string
    kind: "delivered" | "read"
    upToSeq: number
    at: string
  }
  Presence: { userId: string; online: boolean }
  Typing: { conversationId: string; userId: string; isTyping: boolean }
  AnnouncementCreated: Announcement
  AnnouncementReceipt: {
    announcementId: string
    userId: string
    kind: "delivered" | "read"
    at: string
  }
}

export type ChatHubEventName = keyof ChatHubEvents
