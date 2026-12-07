import { useTranslation } from "../../../i18n/I18nProvider"
import Icon from "../../../components/ui/Icon"
import EmptyState from "../../../components/ui/EmptyState"
import { chatTimeLabel } from "../format"
import type { ConversationSummary } from "../types"
import ChatAvatar from "./ChatAvatar"
import ReceiptTicks from "./ReceiptTicks"

export type ConversationListProps = {
  conversations: ConversationSummary[]
  presence: string[]
  myUserId?: string
  activeId?: string
  announcementsUnread: number
  onSelect: (id: string) => void
  onOpenAnnouncements: () => void
  onNewChat: () => void
}

/** The thread list: a pinned read-only Announcements row, then one row per peer. */
export default function ConversationList({
  conversations,
  presence,
  myUserId,
  activeId,
  announcementsUnread,
  onSelect,
  onOpenAnnouncements,
  onNewChat,
}: ConversationListProps) {
  const { t, language } = useTranslation()
  const yesterday = t("chat.time.yesterday")

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 items-center justify-between gap-2 border-b border-line-soft px-4">
        <h2 className="text-base font-semibold text-ink">{t("chat.title")}</h2>
        <button
          type="button"
          onClick={onNewChat}
          aria-label={t("chat.newChat")}
          title={t("chat.newChat")}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-page hover:text-ink"
        >
          <Icon name="plus" size={19} />
        </button>
      </div>

      <nav
        aria-label={t("chat.title")}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <button
          type="button"
          onClick={onOpenAnnouncements}
          className={`flex w-full items-center gap-3 border-b border-line-soft px-4 py-3 text-start transition-colors ${
            activeId === "announcements" ? "bg-primary-soft" : "hover:bg-page"
          }`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
            <Icon name="bell" size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-ink">
              {t("chat.announcements.title")}
            </span>
            <span className="block truncate text-xs text-muted">
              {t("chat.announcements.subtitle")}
            </span>
          </span>
          {announcementsUnread > 0 && (
            <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-on-primary">
              {announcementsUnread > 99 ? "99+" : announcementsUnread}
            </span>
          )}
        </button>

        {conversations.length === 0 ? (
          <EmptyState
            title={t("chat.empty.list")}
            description={t("chat.empty.listHint")}
            icon={<Icon name="chat" size={26} />}
            action={
              <button
                type="button"
                onClick={onNewChat}
                className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover"
              >
                {t("chat.newChat")}
              </button>
            }
          />
        ) : (
          <ul>
            {conversations.map((conversation) => {
              const online = presence.includes(conversation.peer.id)
              const last = conversation.lastMessage
              const mine =
                last !== null &&
                last !== undefined &&
                !!myUserId &&
                last.senderId.toLowerCase() === myUserId.toLowerCase()
              const receipt =
                last && mine
                  ? conversation.peerReadSeq >= last.seq
                    ? "read"
                    : conversation.peerDeliveredSeq >= last.seq
                      ? "delivered"
                      : "sent"
                  : undefined
              return (
                <li key={conversation.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(conversation.id)}
                    aria-current={
                      activeId === conversation.id ? "true" : undefined
                    }
                    className={`flex w-full items-center gap-3 px-4 py-3 text-start transition-colors ${
                      activeId === conversation.id
                        ? "bg-primary-soft"
                        : "hover:bg-page"
                    }`}
                  >
                    <ChatAvatar
                      initials={conversation.peer.initials}
                      online={online}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-ink">
                          {conversation.peer.fullName}
                        </span>
                        <span className="shrink-0 text-[11px] text-muted">
                          {chatTimeLabel(
                            conversation.lastMessageAt,
                            language,
                            yesterday,
                          )}
                        </span>
                      </span>
                      <span className="mt-0.5 flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1 text-xs text-muted">
                          {receipt && <ReceiptTicks state={receipt} />}
                          <span className="truncate">
                            {last
                              ? last.kind === "image"
                                ? t("chat.lastMessage.image")
                                : last.kind === "document"
                                  ? t("chat.lastMessage.document")
                                  : last.preview
                              : ""}
                          </span>
                        </span>
                        {conversation.unreadCount > 0 && (
                          <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-on-primary">
                            {conversation.unreadCount > 99
                              ? "99+"
                              : conversation.unreadCount}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </nav>
    </div>
  )
}
