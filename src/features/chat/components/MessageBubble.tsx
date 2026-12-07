import { Fragment, type ReactNode } from "react"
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
      <Fragment key={index}>{enlargeEmoji(part)}</Fragment>
    ),
  )
}

const EMOJI = /(\p{Emoji_Presentation}[\p{Emoji_Modifier}\p{Extended_Pictographic}\uFE0F\u200D]*)/gu

/** Emoji sit slightly larger than the words around them, as in WhatsApp. */
function enlargeEmoji(text: string): ReactNode {
  const parts = text.split(EMOJI)
  if (parts.length === 1) return text
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <span key={index} className="text-[16px] leading-none">
        {part}
      </span>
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
      <p className="flex items-center gap-2 px-1.5 pt-1 text-[13.6px] italic text-bubble-meta-out">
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
        className="block overflow-hidden rounded-md"
      >
        <img
          src={src}
          alt={attachment.fileName}
          width={attachment.width ?? 240}
          height={attachment.height ?? 160}
          loading="lazy"
          className="block max-h-[338px] w-auto max-w-full object-cover"
        />
      </button>
    )
  }

  const href = chatApi.attachmentUrl(attachment.id) + `?${chatApi.authQuery()}`
  return (
    <a
      href={href}
      download={attachment.fileName}
      className="flex w-60 max-w-full items-center gap-2 rounded-md bg-bubble-quote p-2.5"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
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

/** The notch beside the first bubble of a run: 8 x 13, drawn outside the bubble. */
function Tail({ mine }: { mine: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 8 13"
      width="7"
      preserveAspectRatio="none"
      height="13"
      className={`absolute top-0 fill-current ${
        mine
          ? "-end-[6.6px] text-bubble-out rtl:-scale-x-100"
          : "-start-[6.6px] -scale-x-100 text-bubble-in rtl:scale-x-100"
      }`}
    >
      <path d="M0 0H6.2C7.8 0 8.4 1.5 7.4 2.9L0 12.8Z" />
    </svg>
  )
}

/**
 * One chat bubble, measured from WhatsApp: own messages on the end side, text always rendered
 * as text. The time floats after the text, so it shares the last line when there is room.
 */
export default function MessageBubble({
  message,
  language,
  tail = true,
  onOpenImage,
}: {
  message: BubbleMessage
  language: "en" | "ar"
  /** True for the first bubble of a run from one sender. */
  tail?: boolean
  onOpenImage?: (attachment: ChatAttachmentMeta) => void
}) {
  const { t } = useTranslation()
  const { mine, attachment, offers = [], body } = message
  const uploading = message.kind === "text" && !body && message.state === "queued"
  const imageOnly =
    attachment?.kind === "image" && !attachment.purged && !body && offers.length === 0

  const meta = (className: string) => (
    <span
      dir="ltr"
      className={`flex h-[15px] items-center gap-[3px] whitespace-nowrap text-[12px] leading-[15px] ${
        mine ? "text-bubble-meta-out" : "text-bubble-meta"
      } ${className}`}
    >
      <time dateTime={message.createdAt} title={formatDateTime(message.createdAt, localeFor(language))}>
        {chatBubbleTime(message.createdAt, language).replace(/AM|PM/, (half) => half.toLowerCase())}
      </time>
      {mine && (
        <ReceiptTicks
          state={message.state ?? "sent"}
          deliveredAt={message.deliveredAt}
          readAt={message.readAt}
          onDark
        />
      )}
    </span>
  )
  // Physical side: a right-to-left message in an English UI must not move the time.
  const floated = `relative -mb-[7px] mt-[9px] ${
    language === "ar" ? "float-left -left-0.5 mr-0.5" : "float-right -right-0.5 ml-0.5"
  }`

  return (
    <li
      className={`flex flex-col ${mine ? "items-end" : "items-start"} ${tail ? "mt-1" : "-mt-1.5"}`}
    >
      <div
        className={`relative max-w-[85%] rounded-[7.5px] p-[3px] font-chat text-[14.35px] leading-[19px] text-bubble-text shadow-[0_1px_0.5px_rgb(11_20_26/0.13)] sm:max-w-[65%] ${
          mine ? "bg-bubble-out" : "bg-bubble-in"
        } ${tail ? (mine ? "rounded-se-none" : "rounded-ss-none") : ""}`}
      >
        {tail && <Tail mine={mine} />}

        {offers.length > 0 && (
          <ul className="mb-0.5 space-y-0.5">
            {offers.map((offer) => (
              <li key={offer.id}>
                <Link
                  to={`/offers/${offer.id}`}
                  className={`block min-w-52 overflow-hidden rounded-md border-s-4 bg-bubble-quote px-2.5 pb-2 pt-1.5 hover:brightness-110 ${
                    mine ? "border-white" : "border-bubble-accent"
                  }`}
                  title={offer.customerName}
                >
                  <span
                    className={`block text-start text-[12.8px] font-medium ${
                      mine ? "text-white" : "text-bubble-accent"
                    }`}
                    dir="ltr"
                  >
                    {offer.reference}
                  </span>
                  {offer.customerName && (
                    <span className="block truncate text-[13.6px] text-bubble-meta-out">
                      {offer.customerName}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}

        {attachment && (
          <div className="relative">
            <Attachment attachment={attachment} onOpenImage={onOpenImage} />
            {imageOnly &&
              meta("pointer-events-none absolute bottom-1 end-1 rounded bg-black/45 px-1 !text-white")}
          </div>
        )}

        {!imageOnly && (
          <div className="flow-root px-1.5 pb-[5px] pt-[3.5px]">
            {body ? (
              <p dir="auto" className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                {linkify(body)}
                {meta(floated)}
              </p>
            ) : (
              <>
                {uploading && (
                  <p className="text-xs text-bubble-meta-out">
                    {t("chat.attachment.uploading", { percent: message.progress ?? 0 })}
                  </p>
                )}
                {meta("justify-end")}
              </>
            )}
          </div>
        )}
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
