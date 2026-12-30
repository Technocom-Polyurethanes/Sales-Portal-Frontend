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
  testId?: string
}

const STYLES: Record<ReviewStatus | "IssuedWithoutApproval", string> = {
  NotSubmitted: "bg-neutral-200 text-neutral-700",
  PendingReview: "bg-warning/10 text-warning",
  ChangesRequested: "bg-danger/10 text-danger",
  Approved: "bg-success/10 text-success",
  Exempt: "bg-sky-100 text-sky-800",
  IssuedWithoutApproval: "bg-sky-100 text-sky-800",
}

export default function ReviewBadge({
  reviewStatus = "NotSubmitted",
  issuedWithoutApproval = false,
  isReleased = false,
  reviewedByName,
  reviewedAt,
  className = "",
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
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${STYLES[key]} ${className}`}
    >
      {t(`reviews.badges.${key}`)}
    </span>
  )
}
