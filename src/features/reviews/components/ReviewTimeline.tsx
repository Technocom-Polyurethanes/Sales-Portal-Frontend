import { useTranslation } from "../../../i18n/I18nProvider"
import { formatDateTime } from "../../../lib/formatters/date"
import { localeForLanguage } from "../../../lib/formatters/locale"
import type { DocumentReviewRecord } from "../types"

export type ReviewTimelineProps = {
  reviews: DocumentReviewRecord[]
}

const ACTION_KEYS = new Set([
  "submitted",
  "withdrawn",
  "approved",
  "changes_requested",
  "revoked",
  "invalidated",
])

export default function ReviewTimeline({ reviews }: ReviewTimelineProps) {
  const { t, language } = useTranslation()
  const locale = localeForLanguage(language)

  if (reviews.length === 0) {
    return <p className="text-xs text-muted">{t("reviews.timeline.empty")}</p>
  }

  return (
    <ol className="space-y-2.5 border-s border-line-soft ps-3">
      {reviews.map((entry) => {
        const label = ACTION_KEYS.has(entry.action)
          ? t(
              `reviews.timeline.${entry.action as "submitted" | "withdrawn" | "approved" | "changes_requested" | "revoked" | "invalidated"}`,
            )
          : entry.action
        return (
          <li key={entry.id} className="space-y-0.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-ink">
                {label} · <span className="text-muted">{entry.actorName}</span>
              </span>
              <span className="flex items-center gap-2 text-muted tabular-nums">
                <span>
                  {t("reviews.labels.versionTag", { version: entry.version })}
                </span>
                <bdi dir="ltr">{formatDateTime(entry.createdAt, locale)}</bdi>
              </span>
            </div>
            {entry.note ? (
              <p className="rounded bg-page/70 px-2.5 py-1.5 text-ink">
                {entry.note}
              </p>
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}
