import { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import PageHeader from "../../../app/layout/PageHeader"
import PagedTable from "../../../components/PagedTable"
import Button from "../../../components/ui/Button"
import ConfirmDialog from "../../../components/ui/ConfirmDialog"
import Icon from "../../../components/ui/Icon"
import SearchField from "../../../components/ui/SearchField"
import { useTranslation } from "../../../i18n/I18nProvider"
import { formatIsoDay } from "../../../lib/formatters/date"
import { localeForLanguage } from "../../../lib/formatters/locale"
import { formatCurrency } from "../../../lib/formatters/number"
import { useAsyncData } from "../../../lib/hooks/useAsyncData"
import { useDelete } from "../../../lib/hooks/useDelete"
import { usePermissions } from "../../account/hooks/usePermissions"
import { customersApi } from "../api"
import { type Column } from "../../../components/ui/DataTable"
import CustomerDialog from "../components/CustomerDialog"
import type { Customer } from "../types"

export default function CustomersPage() {
  const { t, language } = useTranslation()
  const navigate = useNavigate()
  const { can } = usePermissions()
  const canCreate = can("catalog.create")
  const canEdit = can("catalog.edit")
  const canDelete = can("catalog.delete")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Customer | undefined>()
  const { data, loading, error, reload, refresh } = useAsyncData(
    () => customersApi.listPage(search, page),
    [search, page],
    { live: ["customers", "offers"] },
  )

  const deletion = useDelete({
    remove: (customer: Customer) => customersApi.delete(customer.id),
    name: (customer: Customer) => customer.name,
    onDeleted: refresh,
  })

  const locale = localeForLanguage(language)

  const openNew = () => {
    setEditing(undefined)
    setDialogOpen(true)
  }

  const openEdit = (customer: Customer) => {
    setEditing(customer)
    setDialogOpen(true)
  }

  const columns = useMemo<Column<Customer>[]>(
    () => [
      {
        key: "code",
        header: t("customers.code"),
        width: 100,
        render: (customer) => (
          <span dir="ltr" className="font-mono text-sm text-muted tabular-nums">
            {customer.customerCode ?? customer.code}
          </span>
        ),
      },
      {
        key: "name",
        header: t("customers.name"),
        render: (customer) => (
          <span className="font-medium text-ink">{customer.name}</span>
        ),
      },
      {
        key: "city",
        header: t("customers.cityEn"),
        secondary: true,
        render: (customer) => (
          <span className="text-muted">{customer.city || "—"}</span>
        ),
      },
      {
        key: "cityAr",
        header: t("customers.cityAr"),
        secondary: true,
        render: (customer) => (
          <span className="text-muted">{customer.cityAr || "—"}</span>
        ),
      },
      {
        key: "contact",
        header: t("customers.contact"),
        secondary: true,
        render: (customer) => (
          <span className="text-muted">{customer.contactPerson || "—"}</span>
        ),
      },
      {
        key: "offers",
        header: t("customers.offers"),
        align: "end",
        width: 80,
        render: (customer) => (
          <span className="font-mono text-sm text-ink tabular-nums">
            {customer.offersCount ?? 0}
          </span>
        ),
      },
      {
        key: "totalValue",
        header: t("customers.totalValue"),
        align: "end",
        width: 160,
        render: (customer) => (
          <span className="font-mono text-sm font-medium text-ink tabular-nums">
            {formatCurrency(customer.totalValue ?? 0, "EGP", locale)}
          </span>
        ),
      },
      {
        key: "lastOffer",
        header: t("customers.lastOffer"),
        secondary: true,
        width: 120,
        render: (customer) => (
          <span className="text-muted tabular-nums" dir="ltr">
            {customer.lastOfferDate
              ? formatIsoDay(customer.lastOfferDate, locale)
              : "—"}
          </span>
        ),
      },
      {
        key: "actions",
        header: t("common.actions"),
        align: "end",
        width: 140,
        render: (customer) => (
          <div className="flex items-center justify-end gap-2">
            {canEdit && (
              <Button
                variant="ghost"
                size="sm"
                onClick={(event) => {
                  event.stopPropagation()
                  openEdit(customer)
                }}
                aria-label={t("common.edit", { name: customer.name })}
              >
                <Icon name="edit" size={16} />
                {t("common.edit")}
              </Button>
            )}
            {canDelete && (
              <Button
                variant="danger"
                size="sm"
                data-testid="delete-button"
                aria-label={t("common.deleteTitle", { name: customer.name })}
                onClick={(event) => {
                  event.stopPropagation()
                  deletion.setTarget(customer)
                }}
              >
                <Icon name="trash" size={16} />
              </Button>
            )}
          </div>
        ),
      },
    ],
    [t, locale, canEdit, canDelete],
  )

  const visibleColumns =
    canEdit || canDelete
      ? columns
      : columns.filter((column) => column.key !== "actions")

  return (
    <>
      <PageHeader
        title={t("customers.title")}
        subtitle={t("customers.subtitle")}
        action={
          canCreate ? (
            <Button variant="primary" icon={<Icon name="plus" size={18} />} onClick={openNew}>
              {t("customers.newCustomer")}
            </Button>
          ) : undefined
        }
      />

      <div className="mb-6">
        <SearchField
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
          placeholder={t("customers.search")}
        />
      </div>

      <PagedTable
        data={data}
        loading={loading}
        error={error}
        columns={visibleColumns}
        rowKey={(customer) => customer.id}
        onRowClick={(customer) => navigate(`/customers/${customer.id}`)}
        rowActionLabel={(customer) => t("common.open", { name: customer.name })}
        onPageChange={setPage}
        onRetry={reload}
        query={search}
        onClearSearch={() => {
          setSearch("")
          setPage(1)
        }}
        hasFilters={search.trim() !== ""}
        createLabel={canCreate ? t("customers.newCustomer") : undefined}
        onCreate={canCreate ? openNew : undefined}
        emptyTitle={t("customers.empty")}
        skeletonColumns={visibleColumns.length}
      />
      {dialogOpen && (
        <CustomerDialog
          key={editing?.id ?? "new"}
          open
          customer={editing}
          onClose={() => setDialogOpen(false)}
          onSaved={refresh}
        />
      )}
      <ConfirmDialog
        open={deletion.target !== undefined}
        title={deletion.title}
        message={deletion.message}
        loading={deletion.busy}
        onConfirm={deletion.confirm}
        onClose={() => deletion.setTarget(undefined)}
      />
    </>
  )
}