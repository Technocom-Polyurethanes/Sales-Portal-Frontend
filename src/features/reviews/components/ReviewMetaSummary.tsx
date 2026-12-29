import { useTranslation } from "../../../i18n/I18nProvider"
import { formatDateTime } from "../../../lib/formatters/date"
import { localeForLanguage } from "../../../lib/formatters/locale"
import type { Offer } from "../../offers/types"
import type { ReviewStatus } from "../types"

export type ReviewMetaSummaryProps = {
  offer: Offer
  reviewStatus: ReviewStatus
}

/** Shows reviewer feedback and submission, approval, and release metadata. */
export default function ReviewMetaSummary({
  offer,
  reviewStatus,
}: ReviewMetaSummaryProps) {
  const { t, language } = useTranslation()
  const locale = localeForLanguage(language)

  return (
    <>
      {offer.reviewNotes && reviewStatus === "ChangesRequested" ? (
        <div
          role="note"
          className="rounded-md border border-danger/30 bg-danger/10 p-3 text-sm text-ink"
        >
          <p className="text-xs font-semibold text-danger">
            {t("reviews.labels.note")}
          </p>
          <p className="mt-1 whitespace-pre-wrap">{offer.reviewNotes}</p>
        </div>
      ) : null}

      <dl className="grid gap-3 text-xs sm:grid-cols-2">
        {offer.submittedByName ? (
          <div>
            <dt className="text-muted">{t("reviews.labels.submittedBy")}</dt>
            <dd className="font-medium text-ink">
              {offer.submittedByName}
              {offer.submittedForReviewAt ? (
                <span className="ms-1.5 text-muted tabular-nums">
                  (<bdi dir="ltr">{formatDateTime(offer.submittedForReviewAt, locale)}</bdi>)
                </span>
              ) : null}
            </dd>
          </div>
        ) : null}
        {offer.reviewedByName ? (
          <div>
            <dt className="text-muted">{t("reviews.labels.reviewedBy")}</dt>
            <dd className="font-medium text-ink">
              {offer.reviewedByName}
              {offer.reviewedAt ? (
                <span className="ms-1.5 text-muted tabular-nums">
                  (<bdi dir="ltr">{formatDateTime(offer.reviewedAt, locale)}</bdi>)
                </span>
              ) : null}
            </dd>
          </div>
        ) : null}
        {offer.isReleased && offer.releasedByName ? (
          <div className="sm:col-span-2">
            <dt className="text-muted">{t("reviews.labels.releasedBy")}</dt>
            <dd className="font-medium text-ink">
              {offer.releasedByName}
              {offer.releaseReason ? ` — ${offer.releaseReason}` : ""}
            </dd>
          </div>
        ) : null}
      </dl>
    </>
  )
}
