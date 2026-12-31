import { useMemo, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"

import PageHeader from "../../../app/layout/PageHeader"
import PagedTable from "../../../components/PagedTable"
import Badge from "../../../components/ui/Badge"
import Button from "../../../components/ui/Button"
import Card from "../../../components/ui/Card"
import type { Column } from "../../../components/ui/DataTable"
import Icon from "../../../components/ui/Icon"
import TableSkeleton from "../../../components/ui/TableSkeleton"
import { useTranslation } from "../../../i18n/I18nProvider"
import { formatIsoDay } from "../../../lib/formatters/date"
import { localeForLanguage } from "../../../lib/formatters/locale"
import { formatCurrency } from "../../../lib/formatters/number"
import { useAsyncData } from "../../../lib/hooks/useAsyncData"
import type { OfferListItem } from "../../offers/types"
import { usePermissions } from "../../account/hooks/usePermissions"
import ReviewBadge from "../../reviews/components/ReviewBadge"
import { customersApi } from "../api"
import CustomerDialog from "../components/CustomerDialog"
import type { Customer } from "../types"

export default function CustomerHistoryPage() {
  const { t, language } = useTranslation()
  const navigate = useNavigate()
  const { can } = usePermissions()
  const { id = "" } = useParams()
  const [page, setPage] = useState(1)
  const [dialogOpen, setDialogOpen] = useState(false)
  const {
    data: customer,
    loading,
    error,
    refresh,
  } = useAsyncData(() => customersApi.get(id), [id], {
    live: ["customers"],
  })
  const {
    data: offers,
    loading: offersLoading,
    error: offersError,
    reload: reloadOffers,
  } = useAsyncData(() => customersApi.offersPage(id, page), [id, page], {
    live: ["offers", "customers"],
  })

  const handleClose = () => {
    setDialogOpen(false)
  }

  const handleSaved = () => {
    refresh()
    setDialogOpen(false)
  }

  const locale = localeForLanguage(language)
  const columns = useMemo<Column<OfferListItem>[]>(
    () => [
      {
        key: "reference",
        header: t("offers.list.reference"),
        width: 180,
        render: (offer) => (
          <span dir="ltr" className="font-mono text-sm font-medium text-ink tabular-nums">
            {offer.reference}
          </span>
        ),
      },
      {
        key: "issueDate",
        header: t("offers.list.issueDate"),
        width: 130,
        render: (offer) => (
          <span className="text-muted tabular-nums" dir="ltr">
            {formatIsoDay(offer.issueDate, locale)}
          </span>
        ),
      },
      {
        key: "total",
        header: t("offers.list.total"),
        align: "end",
        width: 160,
        render: (offer) => (
          <span className="font-mono text-sm font-medium text-ink tabular-nums">
            {formatCurrency(offer.total, offer.currency, locale)}
          </span>
        ),
      },
      {
        key: "status",
        header: t("common.status"),
        width: 240,
        render: (offer) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={offer.status} className="text-xs">
              {t(`offers.status.${offer.status}`)}
            </Badge>
            <ReviewBadge
              reviewStatus={offer.reviewStatus}
              issuedWithoutApproval={offer.issuedWithoutApproval}
              isReleased={offer.isReleased}
            />
          </div>
        ),
      },
    ],
    [t, locale],
  )

  if (loading) {
    return (
      <>
        <PageHeader title={t("customers.title")} />
        <TableSkeleton rows={3} columns={4} />
      </>
    )
  }

  if (error || !customer) {
    return (
      <>
        <PageHeader title={t("customers.title")} />
        <div className="rounded-lg border border-line bg-surface px-5 py-10 text-center">
          <p className="text-sm text-muted">{t("customers.notFound")}</p>
          <Button variant="secondary" className="mt-4" onClick={() => navigate("/customers")}>
            {t("customers.backToCustomers")}
          </Button>
        </div>
      </>
    )
  }

  const totalValue = customer.totalValue ?? 0
  const offersCount = customer.offersCount ?? 0
  const lastOfferDate = customer.lastOfferDate
    ? formatIsoDay(customer.lastOfferDate, locale)
    : "—"

  return (
    <>
      <PageHeader
        eyebrow={t("customers.title")}
        title={customer.name}
        subtitle={customer.customerCode ?? customer.code}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => navigate("/customers")}>
              {t("customers.backToCustomers")}
            </Button>
            {can("catalog.edit") && (
              <Button variant="secondary" icon={<Icon name="edit" size={16} />} onClick={() => setDialogOpen(true)}>
                {t("common.edit")}
              </Button>
            )}
            {can("offers.write") && (
              <Button
                variant="primary"
                icon={<Icon name="plus" size={18} />}
                onClick={() => navigate(`/offers/new?customerId=${customer.id}`)}
              >
                {t("customers.newOffer")}
              </Button>
            )}
          </div>
        }
      />
      {dialogOpen && customer && (
        <CustomerDialog key={customer.id} open customer={customer} onClose={handleClose} onSaved={handleSaved} />
      )}

      {/* Key Metrics */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3 lg:grid-cols-3">
        <MetricCard label={t("customers.offers")} value={String(offersCount)} icon="offers" />
        <MetricCard label={t("customers.totalValue")} value={formatCurrency(totalValue, "EGP", locale)} icon="bank" isPrimary />
        <MetricCard label={t("customers.lastOffer")} value={lastOfferDate} icon="calendar" />
      </div>

      {/* Customer Details */}
      <Card className="mb-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
            <Icon name="user" size={16} className="text-muted" />
            {t("customers.details")}
          </h3>
          {customer.erpNextId && (
            <span className="font-mono text-xs text-muted px-2 py-1 rounded bg-surface-soft">
              ERP: {customer.erpNextId}
            </span>
          )}
        </div>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Detail label={t("customers.code")} value={customer.customerCode ?? customer.code} monospace />
          <Detail label={t("customers.contact")} value={customer.contactPerson} />
          <Detail label={t("customers.email")} value={customer.email} />
          <Detail label={t("customers.phone")} value={customer.phone} />
          <Detail label={t("customers.cityEn")} value={customer.city} />
          <Detail label={t("customers.cityAr")} value={customer.cityAr} />
          {customer.taxId && <Detail label={t("customers.taxId")} value={customer.taxId} monospace />}
          <div className="sm:col-span-2 lg:col-span-4">
            <Detail label={t("customers.address")} value={customer.address} />
          </div>
          {customer.addressAr && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Detail label={t("customers.addressAr")} value={customer.addressAr} />
            </div>
          )}
        </dl>
      </Card>

      {/* Offer History */}
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
          <Icon name="clock" size={16} className="text-muted" />
          {t("customers.history")}
        </h2>
        <span className="font-mono text-xs text-muted">
          {offers?.totalCount ?? 0} {t("customers.offers").toLowerCase()}
        </span>
      </div>
      <PagedTable
        data={offers}
        loading={offersLoading}
        error={offersError}
        columns={columns}
        rowKey={(offer) => offer.id}
        onRowClick={(offer) => navigate(`/offers/${offer.id}`)}
        rowActionLabel={(offer) => t("common.open", { name: offer.reference })}
        onPageChange={setPage}
        onRetry={reloadOffers}
        emptyTitle={t("customers.noHistory")}
        emptyDescription={t("customers.noHistoryHint")}
        skeletonColumns={4}
      />
    </>
  )
}

function MetricCard({
  label,
  value,
  icon,
  isPrimary = false,
}: {
  label: string
  value: string
  icon: "offers" | "bank" | "calendar"
  isPrimary?: boolean
}) {
  return (
    <Card className={`flex items-center gap-4 p-4 ${isPrimary ? "bg-primary-soft border-primary" : ""}`}>
      <div className="flex flex-shrink-0 w-10 h-10 rounded-lg items-center justify-center bg-surface-soft text-muted">
        <Icon name={icon} size={18} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted truncate">{label}</p>
        <p className="mt-0.5 text-lg font-semibold text-ink truncate tabular-nums">
          {isPrimary ? <span className="text-accent">{value}</span> : value}
        </p>
      </div>
    </Card>
  )
}

function Detail({
  label,
  value,
  monospace = false,
}: {
  label: string
  value?: string
  monospace?: boolean
}) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm text-ink tabular-nums" style={monospace ? { fontFamily: "var(--font-mono)" } : undefined}>
        {value || "—"}
      </dd>
    </div>
  )
}