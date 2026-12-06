import { useTranslation } from "../../../i18n/I18nProvider"
import { formatDateTime } from "../../../lib/formatters/date"

export type ReceiptState = "sent" | "delivered" | "read" | "failed" | "queued"

export type ReceiptTicksProps = {
  state: ReceiptState
  deliveredAt?: string | null
  readAt?: string | null
  locale?: "en-US" | "ar-EG"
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
}: ReceiptTicksProps) {
  const { t } = useTranslation()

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
  const tone =
    state === "read" ? "text-primary" : state === "failed" ? "text-danger" : "text-muted"

  return (
    <span className={`inline-flex items-center ${tone}`} title={label}>
      <span aria-hidden="true" className="inline-flex">
        <svg viewBox="0 0 16 12" width="14" height="11" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="m1 6.5 3.5 3.5L12 2" strokeLinecap="round" strokeLinejoin="round" />
          {double && <path d="m6 6.5 3.5 3.5L16 2" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
      </span>
      <span className="sr-only">{label}</span>
    </span>
  )
}
