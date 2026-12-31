import Button from "../../../components/ui/Button"
import Icon from "../../../components/ui/Icon"
import { useTranslation } from "../../../i18n/I18nProvider"

export type OfferDetailsActionsProps = {
  canWrite: boolean
  canDelete: boolean
  canPrint: boolean
  canSubmit?: boolean
  canWithdraw?: boolean
  canChangeStatus?: boolean
  printing?: boolean
  submitting?: boolean
  onSubmitReview?: () => void
  onWithdrawReview?: () => void
  onChangeStatus: () => void
  onPrint: () => void
  onEdit: () => void
  onDelete: () => void
}

export default function OfferDetailsActions({
  canWrite,
  canDelete,
  canPrint,
  canSubmit = false,
  canWithdraw = false,
  canChangeStatus = canWrite,
  printing = false,
  submitting = false,
  onSubmitReview,
  onWithdrawReview,
  onChangeStatus,
  onPrint,
  onEdit,
  onDelete,
}: OfferDetailsActionsProps) {
  const { t } = useTranslation()
  const actionButtonClass = "min-h-[44px] w-full md:w-auto"

  return (
    <div className="w-full shrink-0 border-t border-line-soft pt-4 lg:w-auto lg:border-t-0 lg:pt-0">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-3 lg:justify-end lg:gap-4">
        {canSubmit && onSubmitReview && (
          <Button
            size="sm"
            variant="primary"
            className={actionButtonClass}
            loading={submitting}
            icon={<Icon name="check" size={16} />}
            onClick={onSubmitReview}
          >
            {t("reviews.actions.submit")}
          </Button>
        )}
        {canWithdraw && onWithdrawReview && (
          <Button
            size="sm"
            variant="secondary"
            className={actionButtonClass}
            loading={submitting}
            onClick={onWithdrawReview}
          >
            {t("reviews.actions.withdraw")}
          </Button>
        )}
        {canChangeStatus && (
          <Button
            size="sm"
            variant={canSubmit ? "secondary" : "primary"}
            className={actionButtonClass}
            aria-label={t("offers.details.statusTitle")}
            title={t("offers.details.statusTitle")}
            icon={<Icon name="check" size={16} />}
            onClick={onChangeStatus}
          >
            {t("offers.details.changeStatus")}
          </Button>
        )}
        <div className="grid grid-cols-3 gap-2 md:flex md:items-center md:gap-2">
          <Button
            size="sm"
            variant="secondary"
            className={actionButtonClass}
            disabled={!canPrint}
            loading={printing}
            aria-label={t("offers.details.printTitle")}
            title={
              canPrint ? t("offers.details.printTitle") : t("reviews.printLocked")
            }
            icon={<Icon name="print" size={16} />}
            onClick={onPrint}
          >
            {t("common.print")}
          </Button>
          {canWrite && (
            <Button
              size="sm"
              variant="secondary"
              className={actionButtonClass}
              aria-label={t("offers.details.editTitle")}
              title={t("offers.details.editTitle")}
              icon={<Icon name="edit" size={16} />}
              onClick={onEdit}
            >
              {t("common.edit")}
            </Button>
          )}
          <span
            aria-hidden="true"
            className="hidden h-5 w-px bg-line-soft md:block md:me-1"
          />
          {canDelete && (
            <Button
              size="sm"
              variant="danger"
              className={actionButtonClass}
              aria-label={t("offers.details.deleteTitle")}
              title={t("offers.details.deleteTitle")}
              icon={<Icon name="trash" size={16} />}
              onClick={onDelete}
            >
              {t("common.delete")}
            </Button>
          )}
        </div>
      </div>
      {!canPrint && (
        <p className="mt-2 text-xs font-medium text-warning lg:text-end">
          {t("reviews.printLocked")}
        </p>
      )}
    </div>
  )
}
