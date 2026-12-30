import { useTranslation } from "../../../i18n/I18nProvider"
import { formatDateTime } from "../../../lib/formatters/date"
import { localeForLanguage } from "../../../lib/formatters/locale"
import type { ReviewStatus } from "../types"

export type ReviewBadgeProps = {
  reviewStatus?: ReviewStatus
  issuedWithoutApproval?: boolean
  isReleased?: boolean
  reviewedByName?: string | null
  reviewedAt?: string | null
  className?: string
  compact?: boolean
  testId?: string
}

const STYLES: Record<ReviewStatus | "IssuedWithoutApproval", string> = {
  NotSubmitted: "bg-surface-soft text-muted border-line-soft",
  PendingReview: "bg-warning/10 text-warning border-warning/30",
  ChangesRequested: "bg-danger/10 text-danger border-danger/30",
  Approved: "bg-success/10 text-success border-success/30",
  Exempt: "bg-surface-soft text-muted border-line-soft",
  IssuedWithoutApproval: "bg-warning/15 text-warning border-warning/40",
}

const DOTS: Record<ReviewStatus | "IssuedWithoutApproval", string> = {
  NotSubmitted: "bg-muted",
  PendingReview: "bg-warning",
  ChangesRequested: "bg-danger",
  Approved: "bg-success",
  Exempt: "bg-muted",
  IssuedWithoutApproval: "bg-warning",
}

export default function ReviewBadge({
  reviewStatus = "NotSubmitted",
  issuedWithoutApproval = false,
  isReleased = false,
  reviewedByName,
  reviewedAt,
  className = "",
  compact = false,
  testId,
}: ReviewBadgeProps) {
  const { t, language } = useTranslation()
  const locale = localeForLanguage(language)

  const key: ReviewStatus | "IssuedWithoutApproval" =
    (issuedWithoutApproval || isReleased) &&
    reviewStatus !== "Approved" &&
    reviewStatus !== "Exempt"
      ? "IssuedWithoutApproval"
      : reviewStatus

  const tooltip = [
    reviewedByName,
    reviewedAt ? formatDateTime(reviewedAt, locale) : undefined,
  ]
    .filter(Boolean)
    .join(" · ")

  return (
    <span
      data-testid={testId}
      title={tooltip || undefined}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${STYLES[key]} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${DOTS[key]}`}
      />
      {t(
        compact ? `offers.card.reviewLabels.${key}` : `reviews.badges.${key}`,
      )}
    </span>
  )
}
