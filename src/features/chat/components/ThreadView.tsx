import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react"

import { useTranslation } from "../../../i18n/I18nProvider"
import Icon from "../../../components/ui/Icon"
import { useChat, useChatConversation, useChatPresence } from "../ChatProvider"
import { chatApi } from "../api"
import type { SendInput } from "../engine"
import { highestSeq } from "../outbox"
import { dayKey, dayLabel } from "../format"
import type { ChatAttachmentMeta, ChatMessage } from "../types"
import ChatAvatar from "./ChatAvatar"
import ChatLightbox from "./ChatLightbox"
import Composer, { MAX_BODY } from "./Composer"
import ConnectionBanner from "./ConnectionBanner"
import MessageBubble, { type BubbleMessage } from "./MessageBubble"

export type ThreadViewProps = {
  conversationId?: string
  peer: { id: string; fullName: string; initials: string }
  onBack?: () => void
}

const NEAR_BOTTOM_PX = 80

function lightboxUrl(id: string): string {
  return chatApi.attachmentUrl(id) + `?${chatApi.authQuery()}`
}

/**
 * One 1:1 thread. History loads are independent of the composer: cached messages render on the
 * first frame, older pages load in the background without blocking sending or shifting scroll.
 */
export default function ThreadView({
  conversationId,
  peer,
  onBack,
}: ThreadViewProps) {
  const { t, language } = useTranslation()
  const { engine, userId, store } = useChat()
  const {
    conversations,
    messages,
    outbox,
    connection,
    historyLoading,
    historyError,
    hasMore,
    typing,
  } = useChatConversation(conversationId)
  const online = useChatPresence(peer.id)
  const [lightbox, setLightbox] = useState<ChatAttachmentMeta | null>(null)
  const [showJump, setShowJump] = useState(false)
  const [draft, setDraft] = useState("")
  const [now, setNow] = useState(Date.now())
  const logRef = useRef<HTMLDivElement>(null)
  const anchorRef = useRef<number | null>(null)
  const initialReadSeq = useRef<number | null>(null)
  const queuedSends = useRef<SendInput[]>([])

  // Anything typed before the chat engine finished starting is sent as soon as it is ready.
  useEffect(() => {
    if (!engine || queuedSends.current.length === 0) return
    const queued = queuedSends.current
    queuedSends.current = []
    for (const input of queued) void engine.send(input)
  }, [engine])

  const stored: ChatMessage[] = messages ?? []
  // Guids arrive lower-case from .NET and from /me; compare insensitively so an own message
  // can never render as received (or vice versa) over a casing mismatch.
  const isMineId = (id: string) =>
    !!userId && id.toLowerCase() === userId.toLowerCase()
  const activeSummary = conversationId
    ? conversations.find((item) => item.id === conversationId)
    : undefined
  const pending = outbox.filter(
    (item) =>
      item.conversationId === conversationId ||
      (!conversationId && item.recipientUserId === peer.id),
  )
  const peerTyping = typing && typing.until > now

  // The unread divider is fixed when the thread opens, not when the read ack lands.
  useEffect(() => {
    initialReadSeq.current = null
    if (!conversationId) return
    const summary = conversations.find((item) => item.id === conversationId)
    if (summary) initialReadSeq.current = summary.myReadSeq
  }, [conversationId, conversations])

  // Opening a thread never waits: the draft is loaded separately from the history.
  useEffect(() => {
    if (!engine || !conversationId) {
      setDraft("")
      return
    }
    let ignore = false
    void engine.getDraft(conversationId).then((text) => {
      if (!ignore) setDraft(text)
    })
    return () => {
      ignore = true
    }
  }, [engine, conversationId])

  useEffect(() => {
    if (!engine || !conversationId) return
    void engine.openConversation(conversationId)
  }, [engine, conversationId])

  // Leaving the thread means Read must stop being sent for it.
  useEffect(
    () => () => {
      store.setState({ activeConversationId: undefined })
    },
    [store],
  )

  // Only hub arrivals are announced, never a history page: the log itself is not a live region.
  const [announcement, setAnnouncement] = useState("")
  const newestIncoming = useRef<string | null>(null)
  const lastIncoming = [...stored]
    .reverse()
    .find((message) => !isMineId(message.senderId))
  useEffect(() => {
    if (!lastIncoming) return
    if (
      newestIncoming.current === null ||
      lastIncoming.id === newestIncoming.current
    ) {
      newestIncoming.current = lastIncoming.id
      return
    }
    newestIncoming.current = lastIncoming.id
    setAnnouncement(lastIncoming.body ?? t("chat.lastMessage.document"))
  }, [lastIncoming, t])

  useEffect(() => {
    if (!typing || typing.until <= Date.now()) return
    const timer = setInterval(() => setNow(Date.now()), 2000)
    return () => clearInterval(timer)
  }, [typing])

  // Older pages keep the scroll anchored: no jump when they arrive.
  useLayoutEffect(() => {
    const log = logRef.current
    if (!log || anchorRef.current === null) return
    log.scrollTop = log.scrollHeight - anchorRef.current
    anchorRef.current = null
  }, [stored.length])

  const atBottom = () => {
    const log = logRef.current
    return (
      !log ||
      log.scrollHeight - log.scrollTop - log.clientHeight < NEAR_BOTTOM_PX
    )
  }

  const markReadIfAtBottom = () => {
    if (engine && conversationId && atBottom())
      engine.maybeMarkRead(conversationId)
  }

  useEffect(() => {
    markReadIfAtBottom()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored.length, conversationId, engine])

  const loadOlder = () => {
    if (!engine || !conversationId || !hasMore || historyLoading) return
    const log = logRef.current
    if (log) anchorRef.current = log.scrollHeight - log.scrollTop
    void engine.loadOlder(conversationId)
  }

  const scrollToBottom = () => {
    const log = logRef.current
    if (log) log.scrollTop = log.scrollHeight
    setShowJump(false)
    markReadIfAtBottom()
  }

  const firstUnreadSeq =
    initialReadSeq.current === null
      ? undefined
      : stored.find(
          (message) =>
            message.seq > initialReadSeq.current! &&
            !isMineId(message.senderId),
        )?.seq

  const bubbles: BubbleMessage[] = stored.map((message) => ({
    id: message.id,
    mine: isMineId(message.senderId),
    kind: message.kind,
    body: message.body,
    attachment: message.attachment,
    offers: message.offers,
    createdAt: message.createdAt,
    deliveredAt: message.deliveredAt,
    readAt: message.readAt,
    state: !isMineId(message.senderId)
      ? undefined
      : message.readAt || (activeSummary && message.seq <= activeSummary.peerReadSeq)
        ? "read"
        : message.deliveredAt ||
            (activeSummary && message.seq <= activeSummary.peerDeliveredSeq)
          ? "delivered"
          : "sent",
  }))

  const pendingBubbles: BubbleMessage[] = pending.map((item) => ({
    id: item.id,
    mine: true,
    kind: item.kind,
    body: item.body,
    attachment: item.localFile
      ? {
          id: item.attachmentId ?? item.id,
          fileName: item.localFile.name,
          contentType: item.localFile.type,
          sizeBytes: item.localFile.size,
          kind: item.kind === "image" ? "image" : "document",
          hasThumbnail: false,
          purged: false,
        }
      : null,
    createdAt: item.createdAt,
    offers: item.offerLabels,
    state:
      item.state === "failed"
        ? "failed"
        : item.state === "queued" ||
            item.state === "sending" ||
            item.state === "uploading"
          ? "queued"
          : item.state,
    progress: item.uploadProgress,
    errorCode: item.errorCode,
    errorMessage: item.errorMessage,
    onRetry: () => void engine?.retryOutbox(item.id),
    onDelete: () => void engine?.discardOutbox(item.id),
  }))

  const all = [...bubbles, ...pendingBubbles]
  let previousDay = ""

  return (
    <section
      className="flex h-full min-h-0 flex-col bg-page"
      aria-label={peer.fullName}
    >
      <header className="flex h-14 items-center gap-2 border-b border-line-soft bg-surface px-3 sm:px-4">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label={t("common.back")}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-page hover:text-ink"
          >
            <Icon name="arrow" size={18} className="rotate-180 rtl:rotate-0" />
          </button>
        )}
        <ChatAvatar initials={peer.initials} online={online} size="sm" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold text-ink">
            {peer.fullName}
          </h2>
          <p className="truncate text-xs text-muted" aria-live="polite">
            {peerTyping ? t("chat.typing") : online ? t("chat.online") : ""}
          </p>
        </div>
      </header>

      <ConnectionBanner status={connection} />

      {historyLoading && (
        <div
          aria-hidden="true"
          className="h-0.5 w-full overflow-hidden bg-primary-soft"
        >
          <span className="block h-full w-1/3 bg-primary motion-safe:animate-pulse motion-reduce:animate-none" />
        </div>
      )}

      <div
        ref={logRef}
        onScroll={() => {
          setShowJump(!atBottom())
          if (logRef.current && logRef.current.scrollTop < 40) loadOlder()
          markReadIfAtBottom()
        }}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-4"
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col">
          {historyLoading && stored.length === 0 && (
            <div role="status" aria-busy="true" className="space-y-3 py-4">
              {[0, 1, 2, 3].map((index) => (
                <div
                  key={index}
                  className={`flex ${
                    index % 2 ? "justify-end" : "justify-start"
                  }`}
                >
                  <span className="h-10 w-48 animate-pulse rounded-2xl bg-line-soft motion-reduce:animate-none" />
                </div>
              ))}
              <p className="text-center text-xs text-muted">
                {t("chat.history.loading")}
              </p>
            </div>
          )}

          {historyLoading && stored.length > 0 && (
            <p
              role="status"
              aria-busy="true"
              className="flex items-center justify-center gap-2 py-2 text-xs text-muted"
            >
              <span
                aria-hidden="true"
                className="h-3 w-3 rounded-full border-2 border-muted border-t-transparent motion-safe:animate-spin motion-reduce:animate-none"
              />
              {t("chat.history.loadingEarlier")}
            </p>
          )}

          {historyError && (
            <p
              role="alert"
              className="flex items-center justify-center gap-2 py-2 text-xs text-danger"
            >
              {t("chat.history.failed")}
              <button
                type="button"
                onClick={() =>
                  conversationId && engine?.retryHistory(conversationId)
                }
                className="font-semibold underline underline-offset-2"
              >
                {t("common.retry")}
              </button>
            </p>
          )}

          {all.length === 0 && !historyLoading && (
            <p className="py-10 text-center text-sm text-muted">
              {t("chat.empty.thread")}
            </p>
          )}

          <ol className="flex flex-col gap-2" aria-busy={historyLoading}>
            {all.map((message, index) => {
              const day = dayKey(message.createdAt)
              const separator = day !== previousDay
              previousDay = day
              const startsUnread =
                firstUnreadSeq !== undefined &&
                message.id === stored.find((m) => m.seq === firstUnreadSeq)?.id
              // A run keeps one tail; a new day or the unread divider starts another.
              const tail =
                separator || startsUnread || all[index - 1]?.mine !== message.mine
              return (
                <Fragment key={message.id}>
                  {separator && (
                    <li className="my-2 flex justify-center">
                      <span className="rounded-full bg-surface-soft px-3 py-1 text-[11px] font-medium text-muted">
                        {dayLabel(
                          message.createdAt,
                          language,
                          t("chat.time.today"),
                          t("chat.time.yesterday"),
                        )}
                      </span>
                    </li>
                  )}
                  {startsUnread && (
                      <li
                        className="my-1 flex items-center gap-2"
                        aria-label={t("chat.unreadDivider")}
                      >
                        <span className="h-px flex-1 bg-primary/30" />
                        <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary">
                          {t("chat.unreadDivider")}
                        </span>
                        <span className="h-px flex-1 bg-primary/30" />
                      </li>
                    )}
                  <MessageBubble
                    message={message}
                    language={language}
                    tail={tail}
                    onOpenImage={setLightbox}
                  />
                </Fragment>
              )
            })}
          </ol>
        </div>
      </div>

      {showJump && (
        <div className="relative mx-auto w-full max-w-3xl">
          <button
            type="button"
            onClick={scrollToBottom}
            className="absolute -top-12 end-4 z-10 flex h-9 items-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink shadow-bento"
          >
            <Icon name="chevron" size={14} className="rotate-90" />
            {t("chat.jumpToLatest")}
          </button>
        </div>
      )}

      <p role="status" className="sr-only">
        {announcement}
      </p>

      <Composer
        conversationId={conversationId}
        recipientUserId={peer.id}
        draft={draft}
        onDraftChange={(text) => {
          setDraft(text)
          if (conversationId) void engine?.saveDraft(conversationId, text)
        }}
        onTyping={(isTyping) =>
          conversationId && engine?.setTyping(conversationId, isTyping)
        }
        onSend={(input) => {
          if (input.body.length > MAX_BODY) return
          if (!engine) {
            // The composer is usable on the first frame; the send waits for the engine.
            queuedSends.current.push(input)
            return
          }
          void engine.send(input)
        }}
      />

      {lightbox && (
        <ChatLightbox
          src={lightboxUrl(lightbox.id)}
          alt={lightbox.fileName}
          onClose={() => setLightbox(null)}
        />
      )}
    </section>
  )
}
