import { useMemo, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"

import PageHeader from "../../../app/layout/PageHeader"
import PagedTable from "../../../components/PagedTable"
import Badge from "../../../components/ui/Badge"
import Button from "../../../components/ui/Button"
import Card from "../../../components/ui/Card"
import type { Column } from "../../../components/ui/DataTable"
import Icon, { type IconName } from "../../../components/ui/Icon"
import TableSkeleton from "../../../components/ui/TableSkeleton"
import { useTranslation } from "../../../i18n/I18nProvider"
import { formatIsoDay } from "../../../lib/formatters/date"
import { localeForLanguage } from "../../../lib/formatters/locale"
import { formatCurrency } from "../../../lib/formatters/number"
import { useAsyncData } from "../../../lib/hooks/useAsyncData"
import type { OfferListItem } from "../../offers/types"
import { usePermissions } from "../../account/hooks/usePermissions"
import { customersApi } from "../api"

export default function CustomerHistoryPage() {
  const { t, language } = useTranslation()
  const navigate = useNavigate()
  const { can } = usePermissions()
  const { id = "" } = useParams()
  const [page, setPage] = useState(1)
  const {
    data: customer,
    loading,
    error,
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

  const locale = localeForLanguage(language)
  const columns = useMemo<Column<OfferListItem>[]>(
    () => [
      {
        key: "reference",
        header: t("offers.list.reference"),
        render: (offer) => (
          <span dir="ltr" className="font-medium text-primary">
            {offer.reference}
          </span>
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
                onClick={() => navigate(`/customers/${customer.id}/edit`)}
              >
                {t("common.edit")}
              </Button>
            )}
            {can("offers.write") && (
              <Button
                variant="primary"
                icon={<Icon name="plus" size={18} />}
                onClick={() => navigate("/offers/new")}
              >
                {t("customers.newOffer")}
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <StatCard
          label={t("customers.offers")}
          value={String(customer.offersCount ?? 0)}
          icon="offers"
          iconColor="text-blue-600"
          bgColor="bg-blue-50"
        />
        <StatCard
          label={t("customers.totalValue")}
          value={formatCurrency(customer.totalValue ?? 0, "EGP", locale)}
          icon="bank"
          iconColor="text-emerald-600"
          bgColor="bg-emerald-50"
        />
        <StatCard
          label={t("customers.lastOffer")}
          value={customer.lastOfferDate ? formatIsoDay(customer.lastOfferDate, locale) : "—"}
          icon="calendar"
          iconColor="text-amber-600"
          bgColor="bg-amber-50"
        />
      </div>

      <Card className="mb-6 text-sm">
        <h3 className="mb-3 text-sm font-semibold text-ink flex items-center gap-2">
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
  iconColor,
  bgColor,
}: {
  label: string
  value: string
  icon: IconName
  iconColor: string
  bgColor: string
}) {
  return (
    <Card className="flex items-center gap-4 p-4 hover:shadow-md transition-shadow">
      <div className={`flex-shrink-0 w-12 h-12 rounded-xl items-center justify-center ${bgColor} ${iconColor}`}>
        <Icon name={icon} size={20} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-muted truncate">{label}</p>
        <p className="mt-0.5 text-xl font-semibold text-ink truncate">{value}</p>
      </div>
    </Card>
  )
}

function Detail({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-0.5 text-ink">{value || "—"}</p>
    </div>
  )
}
