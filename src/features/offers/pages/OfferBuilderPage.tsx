import { useMemo, useState } from "react"
import { useNavigate, useParams, useSearchParams } from "react-router-dom"

import PageHeader from "../../../app/layout/PageHeader"
import { useTranslation } from "../../../i18n/I18nProvider"
import { useSession } from "../../../features/account/SessionProvider"
import BuilderSkeleton from "../components/BuilderSkeleton"
import BuilderWorkspace from "../components/builder/BuilderWorkspace"
import { offerToDraft, createEmptyDraft } from "../draft"
import { useBuilderCatalog } from "../hooks/useBuilderCatalog"
import { useOffer } from "../hooks/useOffer"

/** New offer: the five step builder with a live document preview. */
export default function OfferBuilderPage() {
  const { t } = useTranslation()
  const { user } = useSession()
  const { id: editId } = useParams()
  const [searchParams] = useSearchParams()
  const sourceId = searchParams.get("from")
  const customerId = searchParams.get("customerId")
  const isEdit = Boolean(editId)

  const { data: catalog, loading, error } = useBuilderCatalog()
  const { data: source, loading: sourceLoading } = useOffer(
    editId ?? sourceId ?? undefined,
  )

  const initialDraft = useMemo(
    () => {
      if (source) {
        return offerToDraft(source, catalog?.banks, {
          products: catalog?.products,
          packageTypes: catalog?.packageTypes,
          customers: catalog?.customers,
        })
      }
      if (customerId && catalog) {
        const customer = catalog.customers.find((c) => c.id === customerId)
        if (customer) {
          return createEmptyDraft(
            {
              customerId: customer.id,
              attention: customer.contactPerson,
              taxId: customer.taxId ?? "",
              paymentTermId: customer.paymentTermId,
              documentLanguage: "en",
            },
            catalog.banks,
          )
        }
      }
      return undefined
    },
    [source, catalog, customerId],
  )

  // The backend numbers a new version itself (highest version of the offer + 1) and keeps it in
  // the chain of parentOfferId even when the reference is changed, this value is only a hint.
  const version = isEdit ? (source?.version ?? 1) : source ? source.version + 1 : 1
  const parentOfferId = isEdit ? source?.parentOfferId : source?.id

  if (loading || ((editId || sourceId) && sourceLoading)) {
    return (
      <>
        <PageHeader
          title={t(isEdit ? "offers.builder.editTitle" : "offers.builder.title")}
          subtitle={t("offers.builder.subtitle")}
        />
        <BuilderSkeleton />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={t(isEdit ? "offers.builder.editTitle" : "offers.builder.title")}
        subtitle={t("offers.builder.subtitle")}
      />

      {error && (
        <p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          {t("common.somethingWrong")}
        </p>
      )}

      {catalog && (
        <BuilderWorkspace
          catalog={catalog}
          initialDraft={initialDraft}
          version={version}
          parentOfferId={parentOfferId}
          editingOfferId={editId}
          user={user}
        />
      )}
    </>
  )
}
