import { api } from "../../lib/api/client"
import { buildApiUrl, readAuthToken } from "../../lib/api/transport"

import type {
  Announcement,
  AnnouncementList,
  AnnouncementReceipts,
  ChatAttachmentMeta,
  ChatMessage,
  ChatPurgeCriteria,
  ChatPurgeJob,
  ChatPurgePreview,
  ChatStorageStats,
  ChatUserSearchResult,
  ConversationSummary,
  MessagesPage,
  SendMessageRequest,
  SendMessageResponse,
} from "./types"

/** Object URLs of files uploaded in the in-browser mock; the real API serves them by id. */
const localAttachmentUrls = new Map<string, string>()

export function registerLocalAttachmentUrl(id: string, url: string): void {
  localAttachmentUrls.set(id, url)
}

function attachmentUrl(id: string, thumbnail = false): string {
  const local = localAttachmentUrls.get(id)
  if (local && !thumbnail) return local
  return buildApiUrl(`/chat/attachments/${id}/${thumbnail ? "thumbnail" : "file"}`)
}

export const chatApi = {
  attachmentUrl,

  searchUsers(q: string, limit = 20): Promise<ChatUserSearchResult[]> {
    return api.get<ChatUserSearchResult[]>("/chat/users/search", { q, limit })
  },

  conversations(updatedSince?: string): Promise<ConversationSummary[]> {
    return api.get<ConversationSummary[]>("/chat/conversations", { updatedSince })
  },

  messages(
    conversationId: string,
    options: { before?: number; after?: number; limit?: number } = {},
  ): Promise<MessagesPage> {
    return api.get<MessagesPage>(`/chat/conversations/${conversationId}/messages`, {
      before: options.before,
      after: options.after,
      limit: options.limit ?? 30,
    })
  },

  send(request: SendMessageRequest): Promise<SendMessageResponse> {
    return api.post<SendMessageResponse>("/chat/messages", request)
  },

  ackDelivered(conversationId: string, seq: number): Promise<void> {
    return api.post<void>(`/chat/conversations/${conversationId}/delivered`, { seq })
  },

  ackRead(conversationId: string, seq: number): Promise<void> {
    return api.post<void>(`/chat/conversations/${conversationId}/read`, { seq })
  },

  presence(): Promise<{ onlineUserIds: string[] }> {
    return api.get<{ onlineUserIds: string[] }>("/chat/presence")
  },

  uploadAttachment(
    file: Blob,
    fileName: string,
    options: {
      thumbnail?: Blob
      width?: number
      height?: number
      onProgress?: (loaded: number, total: number) => void
    } = {},
  ): Promise<ChatAttachmentMeta> {
    const form = new FormData()
    form.append("file", file, fileName)
    if (options.thumbnail) form.append("thumbnail", options.thumbnail, "thumb")
    if (options.width) form.append("width", String(options.width))
    if (options.height) form.append("height", String(options.height))

    return api.request<ChatAttachmentMeta>("/chat/attachments", {
      method: "POST",
      body: form,
      onProgress: options.onProgress
        ? (progress) => options.onProgress!(progress.loaded, progress.total)
        : undefined,
    })
  },

  /** The token for an <img> or a download link (both cannot send an Authorization header). */
  authQuery(): string {
    const token = readAuthToken()
    return token ? `access_token=${encodeURIComponent(token)}` : ""
  },

  // ---------------------------------------------------------------- announcements

  announcements(before?: string, limit = 30): Promise<AnnouncementList> {
    return api.get<AnnouncementList>("/chat/announcements", { before, limit })
  },

  markAnnouncementsRead(request: { ids?: string[]; upToCreatedAt?: string }): Promise<void> {
    return api.post<void>("/chat/announcements/read", request)
  },

  createAnnouncement(body: string, attachmentId?: string): Promise<Announcement> {
    return api.post<Announcement>("/chat/announcements", { body, attachmentId })
  },

  announcementReceipts(id: string): Promise<AnnouncementReceipts> {
    return api.get<AnnouncementReceipts>(`/chat/announcements/${id}/receipts`)
  },

  // ---------------------------------------------------------------- admin storage

  storage(): Promise<ChatStorageStats> {
    return api.get<ChatStorageStats>("/chat/admin/storage")
  },

  purgePreview(criteria: ChatPurgeCriteria): Promise<ChatPurgePreview> {
    return api.post<ChatPurgePreview>("/chat/admin/storage/purge/preview", criteria)
  },

  startPurge(criteria: ChatPurgeCriteria): Promise<ChatPurgeJob> {
    return api.post<ChatPurgeJob>("/chat/admin/storage/purge", { ...criteria, confirm: true })
  },

  purgeJob(jobId: string): Promise<ChatPurgeJob> {
    return api.get<ChatPurgeJob>(`/chat/admin/storage/purge/${jobId}`)
  },
}

export type { ChatMessage }
