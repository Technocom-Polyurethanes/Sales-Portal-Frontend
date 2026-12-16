import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"

import { useSession } from "../account/hooks/useSession"

import { buildApiUrl, readAuthToken } from "../../lib/api/transport"

import { useToast } from "../../components/ui/ToastProvider"

import { useTranslation } from "../../i18n/I18nProvider"

import { openChatDb, wipeChatDb } from "./db"

import { ChatEngine } from "./engine"

import {
  createChatStore,
  initialState,
  unreadTotal,
  useChatSelector,
  useChatState,
  useAnnouncements,
  usePresence,
  type ChatStore,
} from "./store"

import { createSignalRChatTransport, getChatTransport } from "./transport"

import {
  initChatDocumentTitle,
  setChatUnreadCount,
} from "../../lib/documentTitle"

export type ChatContextValue = {
  store: ChatStore

  engine?: ChatEngine

  userId?: string
}

const ChatContext = createContext<ChatContextValue | null>(null)

/** The hub lives next to the API origin, whatever base URL the API uses. */

export function chatHubUrl(origin: string = window.location.origin): string {
  const apiUrl = new URL(buildApiUrl(""), origin)

  return `${apiUrl.origin}/hubs/chat`
}

/**
 * Owns the chat store, the offline database and the engine for the signed-in user. The database
 * is per user and deleted on logout and on account switch (shared computers).
 */

export function ChatProvider({ children }: { children: ReactNode }) {
  const { authenticated, user } = useSession()

  const userId = user?.id

  const [store] = useState(createChatStore)

  const [engine, setEngine] = useState<ChatEngine>()

  const previousUser = useRef<string | undefined>(undefined)

  useEffect(() => {
    let disposed = false

    let created: ChatEngine | undefined

    const previous = previousUser.current

    previousUser.current = authenticated ? userId : undefined

    // Another account (or a logout): nothing of the previous user may stay in memory.

    if (previous && (!authenticated || previous !== userId)) {
      store.setState(initialState)

      if (typeof indexedDB !== "undefined") {
        void wipeChatDb(previous).catch(() => {
          // Another tab may hold the database open; it is retried the next time it opens.
        })
      }
    }

    if (!authenticated || !userId) {
      setEngine(undefined)

      return
    }

    // No IndexedDB (tests, very old browsers): the app still runs, without offline history.

    if (typeof indexedDB === "undefined") return

    void (async () => {
      const db = await openChatDb(userId)

      if (disposed) {
        db.close()

        return
      }

      const transport =
        getChatTransport() ??
        createSignalRChatTransport({
          hubUrl: chatHubUrl(),
          getToken: readAuthToken,
        })

      created = new ChatEngine({ userId, store, db, transport })

      await created.init()

      if (disposed) {
        created.dispose()

        return
      }

      setEngine(created)
    })().catch((error: unknown) => {
      // A closed or blocked database must not break the app; it just has no offline history.

      if (!disposed && import.meta.env.DEV)
        console.warn("Chat is unavailable", error)
    })

    return () => {
      disposed = true

      created?.dispose()

      setEngine(undefined)
    }
  }, [authenticated, userId, store])

  const unread = useChatUnread(store)

  // Announcement arrival reuses the existing toast system (nothing is restyled).

  const { notify } = useToast()

  const { t } = useTranslation()

  const announcements = useChatSelector(store, (state) => state.announcements)

  const newestSeen = useRef<string | null>(null)

  useEffect(() => {
    if (announcements.length === 0) return

    const newest = announcements[0]

    if (newestSeen.current === null) {
      // The first list is history, not an arrival.

      newestSeen.current = newest.createdAt

      return
    }

    if (newest.createdAt <= newestSeen.current) return

    newestSeen.current = newest.createdAt

    if (newest.author.id !== userId) {
      notify(
        t("chat.announcements.title"),
        "info",
        t("chat.announcements.arrived", { author: newest.author.fullName }),
      )
    }
  }, [announcements, notify, t, userId])

  // The tab title carries the unread count, like the badge.

  useEffect(() => {
    initChatDocumentTitle()

    setChatUnreadCount(unread)
  }, [unread])

  const value = useMemo(
    () => ({ store, engine, userId }),
    [store, engine, userId],
  )

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
}

export function useChat(): ChatContextValue {
  const context = useContext(ChatContext)

  if (!context) throw new Error("useChat must be used inside <ChatProvider>")

  return context
}

export function useChatUnread(store: ChatStore): number {
  return useChatSelector(store, unreadTotal)
}

export function useChatUnreadTotal(): number {
  return useChatUnread(useChat().store)
}

/** The engine of the signed-in user, or undefined while the database opens. */

export function useChatEngine(): ChatEngine | undefined {
  return useChat().engine
}

export function useChatUserId(): string | undefined {
  return useChat().userId
}

/** Messages, connection and paging state of one thread (or of the list when id is omitted). */

export function useChatConversation(conversationId?: string) {
  return useChatState(useChat().store, conversationId)
}

export function useChatPresence(userId?: string): boolean {
  return usePresence(useChat().store, userId)
}

export function useChatAnnouncements() {
  return useAnnouncements(useChat().store)
}
