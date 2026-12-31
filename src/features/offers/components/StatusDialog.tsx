import Button from "../../../components/ui/Button"
import Dialog from "../../../components/ui/Dialog"
import { useTranslation } from "../../../i18n/I18nProvider"
import type { ReviewStatus } from "../../reviews/types"
import { OFFER_STATUSES, type OfferStatus } from "../types"

export type StatusDialogProps = {
  open: boolean
  status: OfferStatus
  reviewStatus?: ReviewStatus
  isAdmin?: boolean
  saving: boolean
  onSelect: (status: OfferStatus) => void
  onClose: () => void
}

/** Changes the status of an offer. */
export default function StatusDialog({
  open,
  status,
  reviewStatus = "NotSubmitted",
  isAdmin = false,
  saving,
  onSelect,
  onClose,
}: StatusDialogProps) {
  const { t } = useTranslation()

  const isAllowed = (option: OfferStatus) => {
    if (isAdmin || option === status) return true
    if (status === "draft") {
      return (
        option === "issued" &&
        (reviewStatus === "Approved" || reviewStatus === "Exempt")
      )
    }
    if (status === "issued") {
      return option === "accepted" || option === "rejected"
    }
    return false
  }

  return (
    <Dialog
      open={open}
      title={t("offers.details.changeStatus")}
      onClose={onClose}
      size="sm"
      footer={
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          {t("common.cancel")}
        </Button>
      }
    >
      <ul className="space-y-2">
        {OFFER_STATUSES.map((option) => {
          const allowed = isAllowed(option)
          return (
            <li key={option}>
              <button
                type="button"
                onClick={() => onSelect(option)}
                disabled={saving || !allowed}
                className={`w-full rounded-md border px-3 py-2 text-start text-sm font-medium transition-colors ${
                  option === status
                    ? "border-primary bg-primary-soft text-primary"
                    : allowed
                      ? "border-line bg-surface text-ink hover:bg-page"
                      : "cursor-not-allowed border-line-soft bg-page/50 text-muted opacity-50"
                }`}
              >
                {t(`offers.status.${option}`)}
              </button>
            </li>
          )
        })}
      </ul>
    </Dialog>
  )
}
