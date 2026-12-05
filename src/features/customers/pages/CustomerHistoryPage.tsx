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
        render: (offer) => (
          <span dir="ltr" className="font-medium text-ink">{offer.reference}</span>
        ),
      },
      {
        key: "issueDate",
        header: t("offers.list.issueDate"),
        render: (offer) => (
          <span className="text-muted" dir="ltr">
            {formatIsoDay(offer.issueDate, locale)}
          </span>
        ),
      },
      {
        key: "total",
        header: t("offers.list.total"),
        align: "end",
        render: (offer) => (
          <span className="font-medium text-ink">
            {formatCurrency(offer.total, offer.currency, locale)}
          </span>
        ),
      },
      {
        key: "status",
        header: t("common.status"),
        render: (offer) => (
          <Badge variant={offer.status}>
            {t(`offers.status.${offer.status}`)}
          </Badge>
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
          <Button
            variant="secondary"
            className="mt-4"
            onClick={() => navigate("/customers")}
          >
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
              <Button
                variant="secondary"
                icon={<Icon name="edit" size={16} />}
                onClick={() => setDialogOpen(true)}
              >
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
        <CustomerDialog
          key={customer.id}
          open
          customer={customer}
          onClose={handleClose}
          onSaved={handleSaved}
        />
      )}

      <div className="mb-6 grid gap-4 lg:grid-cols-12">
        <StatCard
          label={t("customers.offers")}
          value={String(offersCount)}
          icon="offers"
          isPrimary={false}
          colSpan="lg:col-span-4"
        />
        <StatCard
          label={t("customers.totalValue")}
          value={formatCurrency(totalValue, "EGP", locale)}
          icon="bank"
          isPrimary={true}
          colSpan="lg:col-span-4"
        />
        <StatCard
          label={t("customers.lastOffer")}
          value={lastOfferDate}
          icon="calendar"
          isPrimary={false}
          colSpan="lg:col-span-4"
        />
      </div>

      <Card className="mb-6">
        <h3 className="mb-4 text-sm font-semibold text-ink flex items-center gap-2">
          <Icon name="help" size={16} className="text-muted" />
          {t("customers.details")}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label={t("customers.code")} value={customer.customerCode ?? customer.code} />
          {customer.erpNextId && (
            <Detail label={t("customers.erpNextId")} value={customer.erpNextId} />
          )}
          <Detail label={t("customers.contact")} value={customer.contactPerson} />
          <Detail label={t("customers.email")} value={customer.email} />
          <Detail label={t("customers.phone")} value={customer.phone} />
          <Detail label={t("customers.cityEn")} value={customer.city} />
          <Detail label={t("customers.cityAr")} value={customer.cityAr} />
          {customer.taxId && <Detail label={t("customers.taxId")} value={customer.taxId} />}
          <div className="sm:col-span-2 lg:col-span-3">
            <Detail label={t("customers.address")} value={customer.address} />
          </div>
          {customer.addressAr && (
            <div className="sm:col-span-2 lg:col-span-3">
              <Detail label={t("customers.addressAr")} value={customer.addressAr} />
            </div>
          )}
        </div>
      </Card>

      <h2 className="mb-3 text-sm font-semibold text-ink flex items-center gap-2">
        <Icon name="clock" size={16} className="text-muted" />
        {t("customers.history")}
      </h2>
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
        skeletonColumns={4}
      />
    </>
  )
}

function StatCard({
  label,
  value,
  icon,
  isPrimary,
  colSpan = "lg:col-span-4",
}: {
  label: string
  value: string
  icon: "offers" | "bank" | "calendar"
  isPrimary: boolean
  colSpan?: string
}) {
  return (
    <Card className={`${colSpan} flex items-start gap-4 p-4 ${isPrimary ? "bg-primary-soft" : ""}`}>
      <div className="flex-shrink-0 w-12 h-12 rounded-xl items-center justify-center bg-surface-soft text-muted">
        <Icon name={icon} size={20} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted truncate">{label}</p>
        <p className="mt-1 text-xl font-semibold text-ink truncate">
          {isPrimary ? <span className="text-accent">{value}</span> : value}
        </p>
      </div>
    </Card>
  )
}

function Detail({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 text-sm text-ink tabular-nums">{value || "—"}</p>
    </div>
  )
}