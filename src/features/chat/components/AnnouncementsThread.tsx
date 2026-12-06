import { useEffect, useRef, useState } from "react"

import { useTranslation } from "../../../i18n/I18nProvider"
import { useToast } from "../../../components/ui/ToastProvider"
import Button from "../../../components/ui/Button"
import Icon from "../../../components/ui/Icon"
import { usePermissions } from "../../account/hooks/usePermissions"
import { chatApi } from "../api"
import { useChat, useChatAnnouncements } from "../ChatProvider"
import { formatFileSize } from "../format"
import type { Announcement, ChatAttachmentMeta } from "../types"
import ChatLightbox from "./ChatLightbox"

/** Admin only: write an announcement (optionally with one file) and send it to everyone. */
export function AnnouncementComposer({
  onSent,
}: {
  onSent?: (announcement: Announcement) => void
}) {
  const { t } = useTranslation()
  const { notify } = useToast()
  const [body, setBody] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [sending, setSending] = useState(false)

  const send = async () => {
    if (!body.trim() && !file) return
    setSending(true)
    try {
      let attachmentId: string | undefined
      if (file) {
        const uploaded = await chatApi.uploadAttachment(file, file.name)
        attachmentId = uploaded.id
      }
      const announcement = await chatApi.createAnnouncement(
        body.trim(),
        attachmentId,
      )
      setBody("")
      setFile(null)
      onSent?.(announcement)
      notify(t("chat.announcements.sent"), "success")
    } catch {
      notify(t("chat.announcements.sendFailed"), "error")
    } finally {
      setSending(false)
    }
  }

  return (
    <form
      className="border-b border-line-soft bg-surface p-3"
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      <div className="mx-auto w-full max-w-3xl">
        {file && (
          <p className="mb-2 flex items-center gap-2 text-xs text-muted">
            <Icon name="package" size={14} />
            <span className="min-w-0 flex-1 truncate">{file.name}</span>
            <span>{formatFileSize(file.size)}</span>
            <button
              type="button"
              onClick={() => setFile(null)}
              aria-label={t("chat.attachment.remove")}
              className="rounded p-1 hover:text-danger"
            >
              <Icon name="close" size={13} />
            </button>
          </p>
        )}
        <div className="rounded-xl border border-line bg-surface p-1.5 transition-colors focus-within:border-primary">
          <textarea
            rows={2}
            value={body}
            maxLength={4000}
            onChange={(event) => setBody(event.target.value)}
            placeholder={t("chat.announcements.placeholder")}
            aria-label={t("chat.announcements.placeholder")}
            className="block max-h-36 w-full resize-none border-0 bg-transparent px-2 py-1.5 text-sm leading-relaxed text-ink placeholder:text-muted focus-visible:outline-none"
          />
          <div className="mt-1 flex items-center justify-between gap-2 px-0.5">
            <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-xs font-medium text-muted hover:bg-page hover:text-ink">
              <Icon name="upload" size={16} />
              {t("chat.attachment.choose")}
              <input
                type="file"
                className="sr-only"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={sending}
              disabled={!body.trim() && !file}
            >
              {t("chat.announcements.send")}
            </Button>
          </div>
        </div>
      </div>
    </form>
  )
}

/** The pinned read-only Announcements thread. Admins also get the composer and "Seen by". */
export default function AnnouncementsThread({
  onBack,
}: {
  onBack?: () => void
}) {
  const { t, language } = useTranslation()
  const { notify } = useToast()
  const { engine } = useChat()
  const { announcements, unread } = useChatAnnouncements()
  const { can } = usePermissions()
  const isAdmin = can("users.manage")
  const [lightbox, setLightbox] = useState<ChatAttachmentMeta | null>(null)
  const [receipts, setReceipts] =
    useState<Awaited<ReturnType<typeof chatApi.announcementReceipts>> | null>(
      null,
    )
  const [receiptsFor, setReceiptsFor] = useState<string | null>(null)
  const marked = useRef(false)

  // Opening the thread marks what is on it as read, once.
  useEffect(() => {
    if (marked.current || announcements.length === 0) return
    marked.current = true
    const unreadIds = announcements
      .filter((item) => !item.readAt)
      .map((item) => item.id)
    if (unreadIds.length > 0) void engine?.markAnnouncementsRead(unreadIds)
  }, [announcements, engine])

  const markAllRead = () => {
    const unreadIds = announcements
      .filter((item) => !item.readAt)
      .map((item) => item.id)
    if (unreadIds.length > 0) void engine?.markAnnouncementsRead(unreadIds)
  }

  const openReceipts = async (id: string) => {
    if (receiptsFor === id) {
      setReceiptsFor(null)
      setReceipts(null)
      return
    }
    setReceiptsFor(id)
    setReceipts(null)
    try {
      setReceipts(await chatApi.announcementReceipts(id))
    } catch {
      setReceiptsFor(null)
      notify(t("common.somethingWrong"), "error")
    }
  }

  const locale = language === "ar" ? "ar-EG" : "en-US"

  return (
    <section
      className="flex h-full min-h-0 flex-col bg-page"
      aria-label={t("chat.announcements.title")}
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
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Icon name="bell" size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold text-ink">
            {t("chat.announcements.title")}
          </h2>
          <p className="truncate text-xs text-muted">
            {t("chat.announcements.subtitle")}
          </p>
        </div>
        {unread > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="text-xs font-semibold text-primary underline-offset-2 hover:underline"
          >
            {t("chat.announcements.markRead")}
          </button>
        )}
      </header>

      {isAdmin && <AnnouncementComposer />}

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {announcements.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">
            {t("chat.announcements.empty")}
          </p>
        ) : (
          <ul className="mx-auto flex w-full max-w-3xl flex-col gap-3">
            {announcements.map((announcement) => (
              <li
                key={announcement.id}
                className={`rounded-xl border bg-surface p-3 ${
                  announcement.readAt ? "border-line-soft" : "border-primary/30"
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-ink">
                    {announcement.author.fullName}
                  </span>
                  <time
                    className="shrink-0 text-[11px] text-muted"
                    dateTime={announcement.createdAt}
                  >
                    {new Date(announcement.createdAt).toLocaleString(locale, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </time>
                </div>
                <p
                  dir="auto"
                  className="mt-1 whitespace-pre-wrap break-words text-sm text-ink"
                >
                  {announcement.body}
                </p>
                {announcement.attachment && !announcement.attachment.purged && (
                  <button
                    type="button"
                    onClick={() => setLightbox(announcement.attachment ?? null)}
                    className="mt-2 flex items-center gap-2 rounded-lg border border-line-soft px-2 py-1.5 text-xs text-ink hover:bg-page"
                  >
                    <Icon name="package" size={15} />
                    <span className="max-w-60 truncate">
                      {announcement.attachment.fileName}
                    </span>
                    <span className="text-muted">
                      {formatFileSize(announcement.attachment.sizeBytes)}
                    </span>
                  </button>
                )}
                {isAdmin && (
                  <div className="mt-2 border-t border-line-soft pt-2">
                    <button
                      type="button"
                      onClick={() => void openReceipts(announcement.id)}
                      aria-expanded={receiptsFor === announcement.id}
                      className="text-xs font-semibold text-primary underline-offset-2 hover:underline"
                    >
                      {receiptsFor === announcement.id && receipts
                        ? t("chat.announcements.seenBy", {
                            read: receipts.read,
                            total: receipts.total,
                          })
                        : t("chat.announcements.viewReceipts")}
                    </button>
                    {receiptsFor === announcement.id && receipts && (
                      <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-xs">
                        {receipts.users.map((user) => (
                          <li
                            key={user.id}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="truncate text-ink">
                              {user.fullName}
                            </span>
                            <span className="shrink-0 text-muted">
                              {user.readAt
                                ? t("chat.announcements.read")
                                : user.deliveredAt
                                  ? t("chat.announcements.delivered")
                                  : t("chat.announcements.notSeen")}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {!isAdmin && !announcement.readAt && (
                  <span className="mt-2 block text-[11px] font-medium text-primary">
                    {t("chat.announcements.new")}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {lightbox && (
        <ChatLightbox
          src={chatApi.attachmentUrl(lightbox.id) + `?${chatApi.authQuery()}`}
          alt={lightbox.fileName}
          onClose={() => setLightbox(null)}
        />
      )}
    </section>
  )
}
