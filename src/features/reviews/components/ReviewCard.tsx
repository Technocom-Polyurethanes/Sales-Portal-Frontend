import { useState } from "react"

import Button from "../../../components/ui/Button"
import Card from "../../../components/ui/Card"
import { useToast } from "../../../components/ui/ToastProvider"
import { useTranslation } from "../../../i18n/I18nProvider"
import { formatDateTime } from "../../../lib/formatters/date"
import { localeForLanguage } from "../../../lib/formatters/locale"
import { useAsyncData } from "../../../lib/hooks/useAsyncData"
import { usePermissions } from "../../account/hooks/usePermissions"
import type { Offer } from "../../offers/types"
import { reviewsApi } from "../api"
import type { ReviewDecision } from "../types"
import ReviewActionDialog from "./ReviewActionDialog"
import ReviewBadge from "./ReviewBadge"
import ReviewTimeline from "./ReviewTimeline"

export type ReviewCardProps = {
  offer: Offer
  isLatestVersion: boolean
  onUpdated: () => void
}

export default function ReviewCard({
  offer,
  isLatestVersion,
  onUpdated,
}: ReviewCardProps) {
  const { t, language } = useTranslation()
  const locale = localeForLanguage(language)
  const { can } = usePermissions()
  const { notify } = useToast()
  const [busy, setBusy] = useState(false)
  const [decision, setDecision] = useState<ReviewDecision | null>(null)

  const reviewStatus = offer.reviewStatus ?? "NotSubmitted"
  const contentRevision = offer.contentRevision ?? 1

  const history = useAsyncData(
    () => reviewsApi.listOfferReviews(offer.id),
    [offer.id, contentRevision, reviewStatus],
    { live: ["offers", "reviews"] },
  )

  const canWrite = can("offers.write")
  const canSubmit =
    canWrite &&
    isLatestVersion &&
    offer.status === "draft" &&
    (reviewStatus === "NotSubmitted" || reviewStatus === "ChangesRequested")
  const canWithdraw =
    canWrite && isLatestVersion && reviewStatus === "PendingReview"
  const canApprove =
    Boolean(offer.canReview) &&
    (reviewStatus === "PendingReview" || Boolean(offer.issuedWithoutApproval))
  const canRequestChanges =
    Boolean(offer.canReview) &&
    isLatestVersion &&
    reviewStatus === "PendingReview"
  const canRevoke =
    Boolean(offer.canReview) &&
    reviewStatus === "Approved" &&
    offer.status === "draft"

  const runAction = async (
    action: () => Promise<unknown>,
    successMessage: string,
  ) => {
    setBusy(true)
    try {
      await action()
      notify(successMessage, "success")
      onUpdated()
      history.refresh()
    } catch (cause) {
      notify(
        cause instanceof Error ? cause.message : t("common.somethingWrong"),
        "error",
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Card
        title={t("reviews.cardTitle")}
        actions={
          <ReviewBadge
            reviewStatus={reviewStatus}
            issuedWithoutApproval={offer.issuedWithoutApproval}
            isReleased={offer.isReleased}
            reviewedByName={offer.reviewedByName}
            reviewedAt={offer.reviewedAt}
          />
        }
      >
        <div className="space-y-4">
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

          {(canSubmit || canWithdraw || canApprove || canRequestChanges || canRevoke) && (
            <div className="flex flex-wrap gap-2">
              {canSubmit && (
                <Button
                  size="sm"
                  variant="primary"
                  loading={busy}
                  onClick={() =>
                    void runAction(
                      () => reviewsApi.submitOffer(offer.id, contentRevision),
                      t("reviews.messages.submitted"),
                    )
                  }
                >
                  {t("reviews.actions.submit")}
                </Button>
              )}
              {canWithdraw && (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={busy}
                  onClick={() =>
                    void runAction(
                      () => reviewsApi.withdrawOffer(offer.id, contentRevision),
                      t("reviews.messages.withdrawn"),
                    )
                  }
                >
                  {t("reviews.actions.withdraw")}
                </Button>
              )}
              {canApprove && (
                <Button
                  size="sm"
                  variant="primary"
                  disabled={busy}
                  onClick={() => setDecision("Approve")}
                >
                  {t("reviews.actions.approve")}
                </Button>
              )}
              {canRequestChanges && (
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busy}
                  onClick={() => setDecision("RequestChanges")}
                >
                  {t("reviews.actions.requestChanges")}
                </Button>
              )}
              {canRevoke && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setDecision("Revoke")}
                >
                  {t("reviews.actions.revoke")}
                </Button>
              )}
            </div>
          )}

          <div>
            <h3 className="mb-2 text-xs font-semibold text-muted">
              {t("reviews.timeline.title")}
            </h3>
            <ReviewTimeline reviews={history.data ?? []} />
          </div>
        </div>
      </Card>

      <ReviewActionDialog
        open={decision !== null}
        decision={decision}
        saving={busy}
        onClose={() => setDecision(null)}
        onConfirm={(note) => {
          if (!decision) return
          const chosen = decision
          setDecision(null)
          const successMsg =
            chosen === "Approve"
              ? t("reviews.messages.approved")
              : chosen === "RequestChanges"
                ? t("reviews.messages.changesRequested")
                : t("reviews.messages.revoked")
          void runAction(
            () =>
              reviewsApi.reviewOffer(offer.id, {
                decision: chosen,
                note,
                contentRevision,
              }),
            successMsg,
          )
        }}
      />
    </>
  )
}
