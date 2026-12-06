import { useEffect, useState } from "react"
import { useLocation, useNavigate, useParams } from "react-router-dom"

import { useTranslation } from "../../../i18n/I18nProvider"
import EmptyState from "../../../components/ui/EmptyState"
import Icon from "../../../components/ui/Icon"
import Dialog from "../../../components/ui/Dialog"
import {
  useChat,
  useChatAnnouncements,
  useChatConversation,
} from "../ChatProvider"
import type { ChatPeer } from "../types"
import AnnouncementsThread from "../components/AnnouncementsThread"
import ConversationList from "../components/ConversationList"
import ThreadView from "../components/ThreadView"
import UserSearch from "../components/UserSearch"

const ANNOUNCEMENTS = "announcements"

/**
 * The full page: two panes on desktop (list on the start side), one view at a time below
 * 768px. /chats/announcements is the pinned read-only thread.
 */
export default function ChatPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { conversationId, peerId } = useParams()
  const { userId } = useChat()
  const { conversations, presence } = useChatConversation()
  const { unread: announcementsUnread } = useChatAnnouncements()
  const [searchOpen, setSearchOpen] = useState(false)
  const peerFromState = (location.state as { peer?: ChatPeer } | null)?.peer

  const activeConversation = conversationId
    ? conversations.find((item) => item.id === conversationId)
    : undefined
  const draftPeer = peerId
    ? (activeConversation?.peer ??
      (peerFromState && peerFromState.id === peerId
        ? peerFromState
        : undefined))
    : undefined

  // /chats/new/:userId for an existing chat redirects to it.
  useEffect(() => {
    if (!peerId) return
    const existing = conversations.find((item) => item.peer.id === peerId)
    if (existing) navigate(`/chats/${existing.id}`, { replace: true })
  }, [peerId, conversations, navigate])

  const threadOpen = Boolean(conversationId) || Boolean(peerId && draftPeer)

  const thread = (() => {
    if (conversationId === ANNOUNCEMENTS) {
      return <AnnouncementsThread onBack={() => navigate("/chats")} />
    }
    if (!activeConversation && !draftPeer) {
      return (
        <div className="flex h-full items-center justify-center">
          <EmptyState
            title={t("chat.empty.pick")}
            description={t("chat.empty.pickHint")}
            icon={<Icon name="chat" size={26} />}
          />
        </div>
      )
    }
    const peer = activeConversation?.peer ?? draftPeer!
    return (
      <ThreadView
        conversationId={activeConversation?.id}
        peer={peer}
        onBack={() => navigate("/chats")}
      />
    )
  })()

  return (
    <>
      <div className="flex min-h-[28rem] flex-1 overflow-hidden bg-surface">
        <div
          className={`w-full shrink-0 border-line-soft md:w-80 md:border-e ${
            threadOpen ? "hidden md:block" : "block"
          }`}
        >
          <ConversationList
            conversations={conversations}
            presence={presence}
            myUserId={userId}
            activeId={conversationId}
            announcementsUnread={announcementsUnread}
            onSelect={(id) => navigate(`/chats/${id}`)}
            onOpenAnnouncements={() => navigate(`/chats/${ANNOUNCEMENTS}`)}
            onNewChat={() => setSearchOpen(true)}
          />
        </div>
        <div
          className={`min-w-0 flex-1 ${
            threadOpen ? "block" : "hidden md:block"
          }`}
        >
          {thread}
        </div>
      </div>

      <Dialog
        open={searchOpen}
        title={t("chat.newChat")}
        onClose={() => setSearchOpen(false)}
        size="sm"
      >
        <UserSearch
          onSelect={(user) => {
            setSearchOpen(false)
            navigate(`/chats/new/${user.id}`, { state: { peer: user } })
          }}
        />
      </Dialog>
    </>
  )
}
