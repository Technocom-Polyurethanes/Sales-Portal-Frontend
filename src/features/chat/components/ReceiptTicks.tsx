import { useId } from "react"

import { useTranslation } from "../../../i18n/I18nProvider"
import { formatDateTime } from "../../../lib/formatters/date"

export type ReceiptState = "sent" | "delivered" | "read" | "failed" | "queued"

export type ReceiptTicksProps = {
  state: ReceiptState
  deliveredAt?: string | null
  readAt?: string | null
  locale?: "en-US" | "ar-EG"
  /** Ticks inside a message bubble: the small WhatsApp glyphs in light tones. */
  onDark?: boolean
}

/**
 * Per-message ticks: one for sent, two for delivered, two in the primary colour for read.
 * The state is also in the accessible name, never colour alone.
 */
export default function ReceiptTicks({
  state,
  deliveredAt,
  readAt,
  locale = "en-US",
  onDark = false,
}: ReceiptTicksProps) {
  const { t } = useTranslation()
  const maskId = useId().replace(/:/g, "")

  const label =
    state === "read"
      ? readAt
        ? t("chat.receipt.readAt", { time: formatDateTime(readAt, locale) })
        : t("chat.receipt.read")
      : state === "delivered"
        ? deliveredAt
          ? t("chat.receipt.deliveredAt", { time: formatDateTime(deliveredAt, locale) })
          : t("chat.receipt.delivered")
        : state === "sent"
          ? t("chat.receipt.sent")
          : state === "failed"
            ? t("chat.receipt.failed")
            : t("chat.receipt.queued")

  const double = state === "delivered" || state === "read"
  // In a bubble, sent and delivered follow the time's colour.
  const tone = onDark
    ? state === "read"
      ? "text-tick-read"
      : state === "failed"
        ? "text-bubble-accent"
        : ""
    : state === "read"
      ? "text-primary"
      : state === "failed"
        ? "text-danger"
        : "text-muted"

  return (
    <span className={`inline-flex items-center ${tone}`} title={label}>
      <span aria-hidden="true" className="inline-flex">
        {/* WhatsApp ticks: tall, skinny checks. The second check is masked out where the
            first check (drawn last, on top) crosses it, so the first cleanly covers it. */}
        {onDark ? (
          <svg viewBox="0 0 16 11" width="16" height="11" fill="none" stroke="currentColor" strokeWidth="1.3">
            {state === "queued" ? (
              <path d="M8 1a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Zm0 2v2.7h2" />
            ) : double ? (
              <path d="m1.2 5.8 3 3L10.6 1.6M7.3 8l.8.8 6.4-7.2" />
            ) : (
              <path d="m3.5 5.8 3 3 6.4-7.2" />
            )}
          </svg>
        ) : double ? (
          <svg viewBox="0 0 15.4 12" width="18" height="14" fill="none" stroke="currentColor" strokeWidth="1.7">
            <defs>
              <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="15.4" height="12">
                <rect x="0" y="0" width="15.4" height="12" fill="white" />
                <path d="M1.2 5.8 4.2 9.8 9 1" stroke="black" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </mask>
            </defs>
            <path d="M6.4 5.8 9.4 9.8 14.2 1" strokeLinecap="round" strokeLinejoin="round" mask={`url(#${maskId})`} />
            <path d="M1.2 5.8 4.2 9.8 9 1" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 10 12" width="12" height="14" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path d="M1.2 5.8 4.2 9.8 9 1" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <span className="sr-only">{label}</span>
    </span>
  )
}
