import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"

import PageHeader from "../../../app/layout/PageHeader"
import Button from "../../../components/ui/Button"
import { useToast } from "../../../components/ui/ToastProvider"
import { useTranslation } from "../../../i18n/I18nProvider"
import { customersApi } from "../api"
import CustomerDialog from "../components/CustomerDialog"
import type { Customer } from "../types"

export default function CustomerEditPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { notify } = useToast()
  const { id = "" } = useParams()
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)

  useEffect(() => {
    let mounted = true
    customersApi
      .get(id)
      .then((data) => {
        if (mounted) {
          setCustomer(data)
          setLoading(false)
          setDialogOpen(true)
        }
      })
      .catch(() => {
        if (mounted) {
          notify(t("customers.notFound"), "error")
          navigate("/customers")
        }
      })
    return () => {
      mounted = false
    }
  }, [id, navigate, notify, t])

  const handleClose = () => {
    setDialogOpen(false)
    navigate("/customers")
  }

  const handleSaved = () => {
    navigate(`/customers/${id}`)
  }

  if (loading) {
    return (
      <>
        <PageHeader title={t("customers.title")} />
        <div className="flex justify-center py-10">
          <div className="animate-pulse rounded-lg bg-line-soft h-8 w-48" />
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        eyebrow={t("customers.title")}
        title={customer?.name ?? ""}
        subtitle={customer?.customerCode ?? customer?.code}
        action={
          <Button variant="secondary" onClick={() => navigate(`/customers/${id}`)}>
            {t("customers.backToCustomers")}
          </Button>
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
    </>
  )
}