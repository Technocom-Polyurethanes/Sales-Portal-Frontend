import { useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"

import { useTranslation } from "../../i18n/I18nProvider"
import Icon from "../../components/ui/Icon"
import {
  useChat,
  useChatAnnouncements,
  useChatConversation,
  useChatUnreadTotal,
} from "./ChatProvider"
import AnnouncementsThread from "./components/AnnouncementsThread"
import ConversationList from "./components/ConversationList"
import ThreadView from "./components/ThreadView"

type DockView =
  | { kind: "list" }
  | { kind: "thread"; id: string }
  | { kind: "announcements" }

/**
 * The floating bubble and its docked panel. Desktop only: below 768px the "Chats" nav item
 * opens the full page instead. Hidden on /chats, so the dock never duplicates the page.
 *
 * Offsets: the launcher sits 5rem from the bottom so it clears the toast area (see the PR).
 */
export default function ChatLauncher() {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const { userId } = useChat()
  const { conversations, presence } = useChatConversation()
  const { unread: announcementsUnread } = useChatAnnouncements()
  const unread = useChatUnreadTotal()
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<DockView>({ kind: "list" })

  if (location.pathname.startsWith("/chats")) return null

  const badge = unread > 99 ? "99+" : String(unread)
  const activeConversation = view.kind === "thread"
    ? conversations.find((item) => item.id === view.id)
    : undefined

  return (
    <>
      {open && (
        <div
          role="dialog"
          aria-label={t("chat.title")}
          className="fixed bottom-32 end-5 z-30 hidden h-[560px] w-[380px] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-bento md:flex"
        >
          <div className="flex min-h-0 flex-1 flex-col">
            {view.kind === "list" && (
              <ConversationList
                conversations={conversations}
                presence={presence}
                myUserId={userId}
                announcementsUnread={announcementsUnread}
                onSelect={(id) => setView({ kind: "thread", id })}
                onOpenAnnouncements={() => setView({ kind: "announcements" })}
                onNewChat={() => {
                  setOpen(false)
                  navigate("/chats")
                }}
              />
            )}
            {view.kind === "thread" && activeConversation && (
              <ThreadView
                conversationId={activeConversation.id}
                peer={activeConversation.peer}
                onBack={() => setView({ kind: "list" })}
              />
            )}
            {view.kind === "announcements" && (
              <AnnouncementsThread onBack={() => setView({ kind: "list" })} />
            )}
          </div>
          <div className="flex items-center justify-between border-t border-line-soft px-2 py-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                navigate(view.kind === "thread" ? `/chats/${view.id}` : "/chats")
              }}
              className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-primary hover:bg-primary-soft"
            >
              <Icon name="arrow" size={14} className="rtl:rotate-180" />
              {t("chat.dock.expand")}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t("common.close")}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-page hover:text-ink"
            >
              <Icon name="close" size={15} />
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={t("chat.dock.open")}
        aria-expanded={open}
        title={t("chat.dock.open")}
        className="fixed bottom-20 end-5 z-30 hidden h-14 w-14 items-center justify-center rounded-full bg-primary text-on-primary shadow-bento transition-transform hover:scale-105 motion-reduce:hover:scale-100 md:flex"
      >
        <Icon name={open ? "close" : "offers"} size={24} />
        {unread > 0 && !open && (
          <span className="absolute -top-1 -end-1 min-w-6 rounded-full border-2 border-surface bg-danger px-1.5 text-center text-[11px] font-bold leading-5 text-on-danger">
            {badge}
          </span>
        )}
      </button>
    </>
  )
}
