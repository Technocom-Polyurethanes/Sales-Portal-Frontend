import type { ReactNode } from "react"
import { Link } from "react-router-dom"

import { useTranslation } from "../../../i18n/I18nProvider"
import type { TranslationKey } from "../../../i18n/types"
import { formatDateTime } from "../../../lib/formatters/date"
import Icon from "../../../components/ui/Icon"
import { chatApi } from "../api"
import { chatBubbleTime, formatFileSize, localeFor } from "../format"
import type { ChatAttachmentMeta } from "../types"
import ReceiptTicks, { type ReceiptState } from "./ReceiptTicks"

export type BubbleMessage = {
  id: string
  mine: boolean
  kind: "text" | "image" | "document"
  body?: string | null
  attachment?: ChatAttachmentMeta | null
  offers?: { id: string; reference: string; customerName?: string }[]
  createdAt: string
  state?: ReceiptState
  deliveredAt?: string | null
  readAt?: string | null
  progress?: number
  errorCode?: string
  errorMessage?: string
  onRetry?: () => void
  onDelete?: () => void
}

/** Turns http(s) links into safe anchors; everything else stays plain text. */
export function linkify(text: string): ReactNode[] {
  const parts = text.split(/(https?:\/\/[^\s<>"']+)/g)
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <a
        key={index}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2"
      >
        {part}
      </a>
    ) : (
      part
    ),
  )
}

function Attachment({
  attachment,
  onOpenImage,
}: {
  attachment: ChatAttachmentMeta
  onOpenImage?: (attachment: ChatAttachmentMeta) => void
}) {
  const { t } = useTranslation()
  if (attachment.purged) {
    return (
      <p className="flex items-center gap-2 text-xs italic opacity-80">
        <Icon name="package" size={15} />
        {t("chat.attachment.removed")}
      </p>
    )
  }

  if (attachment.kind === "image") {
    const src = chatApi.attachmentUrl(attachment.id, true) + `?${chatApi.authQuery()}`
    return (
      <button
        type="button"
        onClick={() => onOpenImage?.(attachment)}
        aria-label={t("chat.attachment.openImage", { name: attachment.fileName })}
        className="block overflow-hidden rounded-lg"
      >
        <img
          src={src}
          alt={attachment.fileName}
          width={attachment.width ?? 240}
          height={attachment.height ?? 160}
          loading="lazy"
          className="max-h-64 w-auto max-w-full object-cover"
        />
      </button>
    )
  }

  const href = chatApi.attachmentUrl(attachment.id) + `?${chatApi.authQuery()}`
  return (
    <a
      href={href}
      download={attachment.fileName}
      className="flex max-w-60 items-center gap-2 rounded-lg border border-current/15 p-2"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-current/10">
        <Icon name="package" size={18} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-semibold" title={attachment.fileName}>
          {attachment.fileName}
        </span>
        <span className="block text-[11px] opacity-80">
          {formatFileSize(attachment.sizeBytes)} · {t("chat.attachment.download")}
        </span>
      </span>
    </a>
  )
}

/** One chat bubble: own messages on the end side, text always rendered as text. */
export default function MessageBubble({
  message,
  language,
  onOpenImage,
}: {
  message: BubbleMessage
  language: "en" | "ar"
  onOpenImage?: (attachment: ChatAttachmentMeta) => void
}) {
  const { t } = useTranslation()
  // Visible label is time-only (AM/PM); the full date stays available on hover.
  const time = chatBubbleTime(message.createdAt, language)
  const fullTime = formatDateTime(message.createdAt, localeFor(language))

  return (
    <li className={`flex flex-col ${message.mine ? "items-end" : "items-start"}`}>
      <div
        className={`relative max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-bento sm:max-w-[75%] ${
          message.mine
            ? "rounded-ee-[3px] bg-primary text-on-primary"
            : "rounded-es-[3px] border border-line-soft bg-surface text-ink"
        }`}
      >
        {/* Bottom tail: a triangle whose hypotenuse bows toward the bubble (concave, like
            WhatsApp); the bottom edge sits flush with the bubble's bottom edge. */}
        <span
          aria-hidden="true"
          className={`absolute -bottom-px h-[11px] w-[9px] rtl:-scale-x-100 ${
            message.mine
              ? "-end-[6px] bg-primary [clip-path:polygon(0_0,38%_62%,100%_100%,0_100%)]"
              : "-start-[6px] bg-surface [clip-path:polygon(100%_0,62%_62%,0_100%,100%_100%)]"
          }`}
        />
        {message.attachment && (
          <div className="mb-1">
            <Attachment attachment={message.attachment} onOpenImage={onOpenImage} />
          </div>
        )}
        {message.offers && message.offers.length > 0 && (
          <ul className="mb-1 flex flex-wrap gap-1">
            {message.offers.map((offer) => (
              <li key={offer.id} className="min-w-0">
                <Link
                  to={`/offers/${offer.id}`}
                  className="inline-flex max-w-full items-center gap-1 rounded-full border border-current/30 px-2 py-0.5 text-[11px] font-medium hover:underline"
                  title={offer.customerName}
                >
                  <Icon name="offers" size={12} className="shrink-0" />
                  <span className="shrink-0 font-semibold" dir="ltr">{offer.reference}</span>
                  {offer.customerName && (
                    <span className="min-w-0 truncate opacity-80">{offer.customerName}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {message.body && (
          <p dir="auto" className="text-base whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            {linkify(message.body)}
          </p>
        )}
        {message.kind === "text" && !message.body && message.state === "queued" && (
          <p className="text-xs opacity-80">
            {t("chat.attachment.uploading", { percent: message.progress ?? 0 })}
          </p>
        )}

        <div
          className={`mt-1 flex items-center justify-end gap-px text-[10px] ${
            message.mine ? "text-on-primary/80" : "text-muted"
          }`}
        >
          <time dateTime={message.createdAt} title={fullTime}>{time}</time>
          {message.mine && <ReceiptTicks state={message.state ?? "sent"} deliveredAt={message.deliveredAt} readAt={message.readAt} onDark />}
        </div>
      </div>

      {message.state === "failed" && (
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-danger">
            {message.errorCode
              ? t(`chat.errors.${message.errorCode.replace("chat.", "")}` as TranslationKey)
              : t("chat.receipt.failed")}
          </span>
          {message.errorMessage && (
            <details className="text-muted">
              <summary className="cursor-pointer">{t("chat.details")}</summary>
              <p className="mt-1 max-w-80 break-words" dir="auto">{message.errorMessage}</p>
            </details>
          )}
          {message.onRetry && (
            <button type="button" onClick={message.onRetry} className="font-semibold text-primary underline-offset-2 hover:underline">
              {t("chat.retry")}
            </button>
          )}
          {message.onDelete && (
            <button type="button" onClick={message.onDelete} className="text-danger underline-offset-2 hover:underline">
              {t("common.delete")}
            </button>
          )}
        </div>
      )}
    </li>
  )
}
