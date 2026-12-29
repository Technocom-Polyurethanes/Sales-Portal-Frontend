import { useState } from "react"

import Card from "../../../components/ui/Card"
import { useToast } from "../../../components/ui/ToastProvider"
import { useTranslation } from "../../../i18n/I18nProvider"
import { isApiError } from "../../../lib/api/errors"
import { useAsyncData } from "../../../lib/hooks/useAsyncData"
import { usePermissions } from "../../account/hooks/usePermissions"
import type { Offer } from "../../offers/types"
import { reviewsApi } from "../api"
import type { ReviewDecision } from "../types"
import OverrideDialog from "./OverrideDialog"
import ReviewActionDialog from "./ReviewActionDialog"
import ReviewActions from "./ReviewActions"
import ReviewBadge from "./ReviewBadge"
import ReviewMetaSummary from "./ReviewMetaSummary"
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
  const { t } = useTranslation()
  const { role } = usePermissions()
  const { notify } = useToast()
  const [busy, setBusy] = useState(false)
  const [decision, setDecision] = useState<ReviewDecision | null>(null)
  const [overridePrompt, setOverridePrompt] = useState<
    | { kind: "release" }
    | { kind: "review"; decision: ReviewDecision; note?: string; message: string }
    | null
  >(null)

  const reviewStatus = offer.reviewStatus ?? "NotSubmitted"
  const contentRevision = offer.contentRevision ?? 1
  const isAdmin = role === "Admin"

  const history = useAsyncData(
    () => reviewsApi.listOfferReviews(offer.id),
    [offer.id, contentRevision, reviewStatus],
    { live: ["offers", "reviews"] },
  )

  const { can } = usePermissions()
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
    (reviewStatus === "PendingReview" ||
      Boolean(offer.issuedWithoutApproval) ||
      (isAdmin && reviewStatus !== "Approved" && reviewStatus !== "Exempt"))
  const canRequestChanges =
    Boolean(offer.canReview) &&
    isLatestVersion &&
    reviewStatus === "PendingReview"
  const canRevoke =
    Boolean(offer.canReview) &&
    reviewStatus === "Approved" &&
    (offer.status === "draft" || isAdmin)
  const canRelease =
    isAdmin &&
    !offer.isReleased &&
    reviewStatus !== "Approved" &&
    reviewStatus !== "Exempt"
  const canWithdrawRelease = isAdmin && Boolean(offer.isReleased)

  const decisionToast = (chosen: ReviewDecision) =>
    chosen === "Approve"
      ? t("reviews.messages.approved")
      : chosen === "RequestChanges"
        ? t("reviews.messages.changesRequested")
        : t("reviews.messages.revoked")

  const submitReview = async (
    chosen: ReviewDecision,
    note?: string,
    override?: { flag: true; reason?: string },
  ) => {
    setBusy(true)
    try {
      await reviewsApi.reviewOffer(offer.id, {
        decision: chosen,
        note,
        contentRevision,
        ...(override ? { override: true, overrideReason: override.reason } : {}),
      })
      notify(decisionToast(chosen), "success")
      setOverridePrompt(null)
      onUpdated()
      history.refresh()
    } catch (cause) {
      if (
        !override &&
        isAdmin &&
        isApiError(cause) &&
        cause.status === 409 &&
        cause.code !== "review.stale"
      ) {
        setOverridePrompt({
          kind: "review",
          decision: chosen,
          note,
          message: cause.message,
        })
        return
      }
      notify(
        cause instanceof Error ? cause.message : t("common.somethingWrong"),
        "error",
      )
    } finally {
      setBusy(false)
    }
  }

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
          <ReviewMetaSummary offer={offer} reviewStatus={reviewStatus} />

          <ReviewActions
            busy={busy}
            canSubmit={canSubmit}
            canWithdraw={canWithdraw}
            canApprove={canApprove}
            canRequestChanges={canRequestChanges}
            canRevoke={canRevoke}
            canRelease={canRelease}
            canWithdrawRelease={canWithdrawRelease}
            onSubmit={() =>
              void runAction(
                () => reviewsApi.submitOffer(offer.id, contentRevision),
                t("reviews.messages.submitted"),
              )
            }
            onWithdraw={() =>
              void runAction(
                () => reviewsApi.withdrawOffer(offer.id, contentRevision),
                t("reviews.messages.withdrawn"),
              )
            }
            onDecision={setDecision}
            onRelease={() => setOverridePrompt({ kind: "release" })}
            onWithdrawRelease={() =>
              void runAction(
                () => reviewsApi.withdrawOfferRelease(offer.id),
                t("reviews.messages.releaseWithdrawn"),
              )
            }
          />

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
          void submitReview(chosen, note)
        }}
      />

      <OverrideDialog
        open={overridePrompt !== null}
        title={
          overridePrompt?.kind === "release"
            ? t("reviews.override.releaseTitle")
            : t("reviews.override.title")
        }
        description={
          overridePrompt?.kind === "release"
            ? t("reviews.override.releaseDescription")
            : (overridePrompt?.message ?? "")
        }
        confirmLabel={
          overridePrompt?.kind === "release"
            ? t("reviews.override.releaseConfirm")
            : t("reviews.override.confirm")
        }
        saving={busy}
        onClose={() => setOverridePrompt(null)}
        onConfirm={(reason) => {
          if (!overridePrompt) return
          if (overridePrompt.kind === "release") {
            setOverridePrompt(null)
            void runAction(
              () => reviewsApi.releaseOffer(offer.id, reason),
              t("reviews.messages.released"),
            )
            return
          }
          void submitReview(overridePrompt.decision, overridePrompt.note, {
            flag: true,
            reason,
          })
        }}
      />
    </>
  )
}
