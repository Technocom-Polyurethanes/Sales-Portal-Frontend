import Button from "../../../components/ui/Button"
import { useTranslation } from "../../../i18n/I18nProvider"
import type { ReviewDecision } from "../types"

export type ReviewActionsProps = {
  busy: boolean
  canSubmit: boolean
  canWithdraw: boolean
  canApprove: boolean
  canRequestChanges: boolean
  canRevoke: boolean
  canRelease: boolean
  canWithdrawRelease: boolean
  onSubmit: () => void
  onWithdraw: () => void
  onDecision: (decision: ReviewDecision) => void
  onRelease: () => void
  onWithdrawRelease: () => void
}

/** Action toolbar rendered inside ReviewCard for submitters, reviewers, and admins. */
export default function ReviewActions({
  busy,
  canSubmit,
  canWithdraw,
  canApprove,
  canRequestChanges,
  canRevoke,
  canRelease,
  canWithdrawRelease,
  onSubmit,
  onWithdraw,
  onDecision,
  onRelease,
  onWithdrawRelease,
}: ReviewActionsProps) {
  const { t } = useTranslation()

  if (
    !canSubmit &&
    !canWithdraw &&
    !canApprove &&
    !canRequestChanges &&
    !canRevoke &&
    !canRelease &&
    !canWithdrawRelease
  ) {
    return null
  }

  return (
    <div className="flex flex-wrap gap-2">
      {canSubmit && (
        <Button size="sm" variant="primary" loading={busy} onClick={onSubmit}>
          {t("reviews.actions.submit")}
        </Button>
      )}
      {canWithdraw && (
        <Button
          size="sm"
          variant="secondary"
          loading={busy}
          onClick={onWithdraw}
        >
          {t("reviews.actions.withdraw")}
        </Button>
      )}
      {canApprove && (
        <Button
          size="sm"
          variant="primary"
          disabled={busy}
          onClick={() => onDecision("Approve")}
        >
          {t("reviews.actions.approve")}
        </Button>
      )}
      {canRequestChanges && (
        <Button
          size="sm"
          variant="danger"
          disabled={busy}
          onClick={() => onDecision("RequestChanges")}
        >
          {t("reviews.actions.requestChanges")}
        </Button>
      )}
      {canRevoke && (
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() => onDecision("Revoke")}
        >
          {t("reviews.actions.revoke")}
        </Button>
      )}
      {canRelease && (
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={onRelease}
        >
          {t("reviews.actions.release")}
        </Button>
      )}
      {canWithdrawRelease && (
        <Button
          size="sm"
          variant="secondary"
          loading={busy}
          onClick={onWithdrawRelease}
        >
          {t("reviews.actions.withdrawRelease")}
        </Button>
      )}
    </div>
  )
}
