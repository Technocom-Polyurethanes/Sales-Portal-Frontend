import { useSyncExternalStore } from "react"

import type { OutboxItem } from "./db"
import type { ChatConnectionStatus } from "./transport"
import type { Announcement, ChatMessage, ConversationSummary } from "./types"

/**
 * One plain store for all chat UI state (the repo has no state library). Components read it
 * with the small hooks below; only the engine writes to it.
 */

export type ChatState = {
  userId?: string
  loaded: boolean
  connection: ChatConnectionStatus
  conversations: ConversationSummary[]
  activeConversationId?: string
  messages: Record<string, ChatMessage[]>
  hasMore: Record<string, boolean>
  historyLoading: Record<string, boolean>
  historyError: Record<string, boolean>
  outbox: OutboxItem[]
  presence: string[]
  typing: Record<string, { userId: string; until: number }>
  announcements: Announcement[]
  announcementsUnread: number
  announcementsLoading: boolean
}

export const initialState: ChatState = {
  loaded: false,
  connection: "idle",
  conversations: [],
  messages: {},
  hasMore: {},
  historyLoading: {},
  historyError: {},
  outbox: [],
  presence: [],
  typing: {},
  announcements: [],
  announcementsUnread: 0,
  announcementsLoading: false,
}

export type ChatStore = {
  getState(): ChatState
  setState(update: Partial<ChatState> | ((state: ChatState) => Partial<ChatState>)): void
  subscribe(listener: () => void): () => void
}

export function createChatStore(): ChatStore {
  let state: ChatState = initialState
  const listeners = new Set<() => void>()

  return {
    getState: () => state,
    setState(update) {
      const patch = typeof update === "function" ? update(state) : update
      state = { ...state, ...patch }
      for (const listener of [...listeners]) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/** The unread badge: conversation unread + unread announcements, 99+ capped by the caller. */
export function unreadTotal(state: ChatState): number {
  const conversations = state.conversations.reduce(
    (sum, conversation) => sum + conversation.unreadCount,
    0,
  )
  return conversations + state.announcementsUnread
}

export function useChatSelector<T>(
  store: ChatStore,
  selector: (state: ChatState) => T,
): T {
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.getState()),
    () => selector(initialState),
  )
}

function useChatStore<T>(store: ChatStore, selector: (state: ChatState) => T): T {
  return useChatSelector(store, selector)
}

export function useChatState(store: ChatStore, conversationId?: string) {
  const connection = useChatStore(store, (state) => state.connection)
  const conversations = useChatStore(store, (state) => state.conversations)
  const messages = useChatStore(store, (state) =>
    conversationId ? state.messages[conversationId] : undefined,
  )
  const outbox = useChatStore(store, (state) => state.outbox)
  const presence = useChatStore(store, (state) => state.presence)
  const typing = useChatStore(store, (state) =>
    conversationId ? state.typing[conversationId] : undefined,
  )
  const hasMore = useChatStore(store, (state) =>
    conversationId ? Boolean(state.hasMore[conversationId]) : false,
  )
  const historyLoading = useChatStore(store, (state) =>
    conversationId ? Boolean(state.historyLoading[conversationId]) : false,
  )
  const historyError = useChatStore(store, (state) =>
    conversationId ? Boolean(state.historyError[conversationId]) : false,
  )

  return {
    connection,
    conversations,
    messages,
    outbox,
    presence,
    typing,
    hasMore,
    historyLoading,
    historyError,
  }
}

export function useUnreadTotal(store: ChatStore): number {
  return useChatStore(store, unreadTotal)
}

export function useAnnouncements(store: ChatStore) {
  const announcements = useChatStore(store, (state) => state.announcements)
  const unread = useChatStore(store, (state) => state.announcementsUnread)
  const loading = useChatStore(store, (state) => state.announcementsLoading)
  return { announcements, unread, loading }
}

export function usePresence(store: ChatStore, userId?: string): boolean {
  return useChatStore(store, (state) =>
    userId ? state.presence.includes(userId) : false,
  )
}
