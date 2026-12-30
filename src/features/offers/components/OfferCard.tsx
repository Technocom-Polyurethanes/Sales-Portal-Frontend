import Badge from "../../../components/ui/Badge"
import Icon from "../../../components/ui/Icon"
import { getDirection } from "../../../i18n/direction"
import { useTranslation } from "../../../i18n/I18nProvider"
import { formatCurrency } from "../../../lib/formatters"
import { formatDateTime } from "../../../lib/formatters/date"
import { localeForLanguage } from "../../../lib/formatters/locale"
import ReviewBadge from "../../reviews/components/ReviewBadge"
import type { OfferListItem } from "../types"

export type OfferCardProps = {
  offer: OfferListItem
  onOpen: (offer: OfferListItem) => void
  onDelete?: (offer: OfferListItem) => void
}

/** One offer as a card: customer, reference, total, review and audit trail. */
export default function OfferCard({ offer, onOpen, onDelete }: OfferCardProps) {
  const { t, language } = useTranslation()
  const locale = localeForLanguage(language)
  const unknownUser = t("offers.list.unknownUser")
  const createdDate = offer.rootCreatedAt ?? offer.createdAt
  const updatedDate = offer.lastModifiedAt ?? offer.updatedAt
  const customer = offer.customerName || t("offers.card.noCustomerYet")
  const deleteLabel = t("offers.card.deleteLabel", { reference: offer.reference })

  return (
    <article
      dir={getDirection(language)}
      onClick={() => onOpen(offer)}
      className="flex h-full w-full flex-col gap-3 rounded-card border border-line bg-surface px-[18px] pt-4 pb-3 hover-fine:border-primary/40"
    >
      <div className="flex items-start justify-between gap-3">
        <bdi
          data-testid="customer-name"
          title={customer}
          className={`block min-w-0 truncate text-[18px] font-semibold leading-snug ${offer.customerName ? "text-ink" : "text-muted"}`}
        >
          {customer}
        </bdi>
        <span data-testid="status-chip" className="shrink-0">
          <Badge variant={offer.status} className="h-[26px] py-0">
            {t(`offers.status.${offer.status}`)}
          </Badge>
        </span>
      </div>

      <div className="flex items-center gap-1.5 text-[13px]">
        <button
          type="button"
          data-testid="reference"
          dir="ltr"
          onClick={(event) => {
            event.stopPropagation()
            onOpen(offer)
          }}
          className="min-w-0 truncate font-semibold text-primary hover-fine:text-primary-hover"
        >
          <bdi>{offer.reference}</bdi>
        </button>
        <span aria-hidden="true" className="text-muted">
          ·
        </span>
        <span data-testid="version" className="shrink-0 text-muted">
          {t("common.version", { version: offer.version })}
        </span>
      </div>

      <div
        data-testid="total"
        className={
          offer.total !== 0
            ? "text-[22px] font-bold leading-tight text-ink tabular-nums"
            : "text-[15px] text-muted"
        }
      >
        {offer.total !== 0 ? (
          <bdi dir="ltr">
            {formatCurrency(offer.total, offer.currency, locale)}
          </bdi>
        ) : (
          t("offers.card.noItemsYet")
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-muted">{t("offers.card.review")}</span>
        <ReviewBadge
          compact
          testId="review-badge"
          className="text-[13px]"
          reviewStatus={offer.reviewStatus}
          issuedWithoutApproval={offer.issuedWithoutApproval}
          isReleased={offer.isReleased}
          reviewedByName={offer.reviewedByName}
          reviewedAt={offer.reviewedAt}
        />
      </div>

      <div className="mt-auto flex items-end justify-between gap-3 border-t border-line-soft pt-3">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-3">
          <div className="min-w-0">
            <div className="text-xs text-muted">
              {t("offers.list.createdBy")}
            </div>
            <bdi
              data-testid="created-by"
              className="block truncate text-[13px] font-semibold text-ink"
            >
              {offer.createdByName || unknownUser}
            </bdi>
            <bdi
              data-testid="created-date"
              dir="ltr"
              className="block text-xs text-muted tabular-nums"
            >
              {createdDate
                ? formatDateTime(createdDate, locale)
                : t("offers.card.noDate")}
            </bdi>
          </div>
          <div className="min-w-0">
            <div className="text-xs text-muted">
              {t("offers.card.updatedBy")}
            </div>
            <bdi
              data-testid="updated-by"
              className="block truncate text-[13px] font-semibold text-ink"
            >
              {offer.lastModifiedByName || unknownUser}
            </bdi>
            <bdi
              data-testid="updated-date"
              dir="ltr"
              className="block text-xs text-muted tabular-nums"
            >
              {updatedDate
                ? formatDateTime(updatedDate, locale)
                : t("offers.card.noDate")}
            </bdi>
          </div>
        </div>

        {onDelete && (
          <button
            type="button"
            data-testid="delete-button"
            aria-label={deleteLabel}
            title={deleteLabel}
            onClick={(event) => {
              event.stopPropagation()
              onDelete(offer)
            }}
            className="activity-press flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line-soft text-deduction hover-fine:border-danger/40 hover-fine:bg-danger/5"
          >
            <Icon name="trash" size={18} />
          </button>
        )}
      </div>
    </article>
  )
}
