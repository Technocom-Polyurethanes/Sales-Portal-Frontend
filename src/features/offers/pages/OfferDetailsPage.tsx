import { useMemo, useState } from "react"

import { useNavigate, useParams } from "react-router-dom"

import PageHeader from "../../../app/layout/PageHeader"

import Badge from "../../../components/ui/Badge"

import Button from "../../../components/ui/Button"

import Card from "../../../components/ui/Card"

import ConfirmDialog from "../../../components/ui/ConfirmDialog"

import Icon from "../../../components/ui/Icon"

import { useToast } from "../../../components/ui/ToastProvider"

import { useTranslation } from "../../../i18n/I18nProvider"

import {
  findPaymentTerm,
  paymentTermConditions,
  paymentTermLabel,
} from "../paymentTerm"

import { formatDateTime, formatIsoDay } from "../../../lib/formatters/date"

import { localeForLanguage } from "../../../lib/formatters/locale"

import { formatCurrency } from "../../../lib/formatters/number"

import { isApiError } from "../../../lib/api/errors"
import { useDelete } from "../../../lib/hooks/useDelete"

import OfferDocumentPreview from "../../../pdf/OfferDocumentPreview"

import type { DocumentLanguage } from "../../../pdf/PdfLanguageProvider"

import { usePrintOffer } from "../../../pdf/PrintProvider"

import { usePermissions } from "../../account/hooks/usePermissions"

import { offersApi } from "../api"

import { banksForOffer } from "../bankSelection"

import DetailsSkeleton from "../components/DetailsSkeleton"

import DocumentLanguageToggle from "../components/DocumentLanguageToggle"

import OfferSummary from "../components/OfferSummary"

import StatusDialog from "../components/StatusDialog"

import VersionHistory from "../components/VersionHistory"

import { offerCreatedAt } from "../createdAt"

import { buildDocumentData, offerToDocumentSource } from "../document"

import { useOfferDetails } from "../hooks/useOfferDetails"

import { withOfferStatus } from "../optimisticStatus"

import type { OfferStatus } from "../types"

export default function OfferDetailsPage() {
  const { t, language } = useTranslation()

  const locale = localeForLanguage(language)

  const { id } = useParams()

  const navigate = useNavigate()

  const { can } = usePermissions()

  const canWrite = can("offers.write")

  const canDelete = can("offers.delete")

  const { data, loading, error, reload, refresh, mutate } = useOfferDetails(id)

  const { notify } = useToast()

  const { print } = usePrintOffer()

  const [statusOpen, setStatusOpen] = useState(false)

  const [saving, setSaving] = useState(false)

  // The document opens in the language the offer was saved in. Switching it here only changes

  // what is shown and printed, the saved language stays as it was.

  const [languageChoice, setLanguageChoice] = useState<{
    offerId: string | undefined
    language: DocumentLanguage
  } | undefined>()

  const documentLanguage: DocumentLanguage =
    languageChoice && languageChoice.offerId === id
      ? languageChoice.language
      : (data?.offer.documentLanguage ?? "en")

  const viewOffer = useMemo(() => {
    if (!data) return undefined

    const term = findPaymentTerm(data.paymentTerms, data.offer.paymentTermId)

    const savedText = (data.offer.paymentTermsText ?? "").trim()

    const savedDefault = paymentTermConditions(
      term,
      data.offer.documentLanguage,
    )

    return {
      term,

      offer: {
        ...data.offer,

        paymentTermsText:
          savedText !== "" && savedText === savedDefault
            ? paymentTermConditions(term, documentLanguage)
            : data.offer.paymentTermsText,
      },
    }
  }, [data, documentLanguage])

  const documentData = useMemo(() => {
    if (!data || !viewOffer) return undefined

    return buildDocumentData(
      offerToDocumentSource(viewOffer.offer, {
        products: data.products,
        packageTypes: data.packageTypes,
      }),
      {
      customer: data.customer,

      company: data.company,

      banks: banksForOffer(
        data.banks,
        data.offer.bankAccountIds,
        data.offer.status !== "draft",
        data.offer.document?.bankAccounts,
      ),

      packageTypes: data.packageTypes,

      language: documentLanguage,

      paymentTermLabel: paymentTermLabel(viewOffer.term, documentLanguage),
    })
  }, [data, documentLanguage, viewOffer])

  const deletion = useDelete<{ id: string; reference: string }>({
    remove: (offer) => offersApi.delete(offer.id),

    name: (offer) => offer.reference,

    onDeleted: () => navigate("/offers"),

    message: (name) => t("offers.deleteMessage", { name }),

    success: (name) => t("offers.deleted", { name }),
  })

  const changeStatus = async (status: OfferStatus) => {
    if (!data) return

    // Optimistic: show the new status and close the dialog at once, roll back on failure.

    const rollback = mutate((current) => withOfferStatus(current, status))

    setStatusOpen(false)

    setSaving(true)

    try {
      await offersApi.setStatus(data.offer.id, status)

      refresh()
    } catch (cause) {
      rollback()

      notify(
        cause instanceof Error ? cause.message : t("common.somethingWrong"),

        "error",
      )
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <>
        <PageHeader title={t("offers.details.title")} />
        <DetailsSkeleton />
      </>
    )
  }

  if (error && !(isApiError(error) && error.status === 404)) {
    return (
      <>
        <PageHeader title={t("offers.details.title")} />
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger"
        >
          <span>{t("common.somethingWrong")}</span>
          <Button size="sm" variant="secondary" onClick={reload}>
            {t("common.retry")}
          </Button>
        </div>
      </>
    )
  }

  if (!data) {
    return (
      <>
        <PageHeader title={t("offers.details.title")} />
        <p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          {t("offers.details.notFound")}
        </p>
      </>
    )
  }

  const { offer, versions, customer } = data

  const versionCount = versions?.length ?? (offer.version > 0 ? 1 : 0)
  const actionButtonClass = "min-h-[44px] w-full md:w-auto"

  return (
    <>
      <section className="no-print mb-6 rounded-xl border border-line-soft bg-surface p-4 sm:p-5 lg:p-6">
        <div className="flex flex-col gap-5 text-start lg:flex-row lg:items-center lg:justify-between lg:gap-8">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
            <div className="min-w-0">
              <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl lg:text-3xl">
                <bdi dir="ltr" className="block break-all tabular-nums">
                  {offer.reference}
                </bdi>
              </h1>
              <p dir="auto" className="mt-1.5 wrap-break-word text-sm text-muted">
                {customer?.name ?? offer.customerName}
              </p>
            </div>

            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted sm:border-s sm:border-line-soft sm:ps-5">
              <span className="inline-flex items-center gap-1.5">
                <span>{t("common.status")}</span>
                <Badge variant={offer.status}>
                  {t(`offers.status.${offer.status}`)}
                </Badge>
              </span>
              {(offer.version > 1 || versionCount > 1) && (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  {offer.version > 1 && (
                    <span className="inline-flex items-center rounded-full border border-line-soft bg-page/60 px-2 py-0.5 text-xs text-muted tabular-nums">
                      v{offer.version}
                    </span>
                  )}
                  {versionCount > 1 && (
                    <span className="inline-flex items-center whitespace-nowrap rounded-full border border-line-soft bg-page/60 px-2 py-0.5 text-xs text-muted tabular-nums">
                      {t("offers.details.versionCount", {
                        count: versionCount,
                      })}
                    </span>
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="w-full shrink-0 border-t border-line-soft pt-4 lg:w-auto lg:border-t-0 lg:pt-0">
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-3 lg:justify-end lg:gap-4">
              {canWrite && (
                <Button
                  size="sm"
                  variant="primary"
                  className={actionButtonClass}
                  aria-label={t("offers.details.statusTitle")}
                  title={t("offers.details.statusTitle")}
                  icon={<Icon name="check" size={16} />}
                  onClick={() => setStatusOpen(true)}
                >
                  {t("offers.details.changeStatus")}
                </Button>
              )}
              <div className="grid grid-cols-3 gap-2 md:flex md:items-center md:gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  className={actionButtonClass}
                  aria-label={t("offers.details.printTitle")}
                  title={t("offers.details.printTitle")}
                  icon={<Icon name="print" size={16} />}
                  onClick={() =>
                    documentData &&
                    print({ data: documentData, language: documentLanguage })
                  }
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
                    onClick={() => navigate(`/offers/new?from=${offer.id}`)}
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
                    onClick={() => deletion.setTarget(offer)}
                  >
                    {t("common.delete")}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="min-w-0 space-y-4">
          <Card title={t("offers.details.summary")}>
            <dl className="mb-4 grid gap-3 rounded-md border border-line-soft bg-page/50 p-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <dt className="text-xs text-muted">
                  {t("offers.list.issueDate")}
                </dt>
                <dd className="font-medium text-ink">
                  {formatIsoDay(offer.issueDate, locale)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">
                  {t("offers.builder.basics.dueDate")}
                </dt>
                <dd className="font-medium text-ink">
                  {formatIsoDay(
                    (offer.validityDays ?? 0) > 0 && documentData?.expiryDate
                      ? documentData.expiryDate
                      : offer.dueDate,
                    locale,
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">
                  {t("offers.builder.basics.customer")}
                </dt>
                <dd className="truncate font-medium text-ink">
                  {customer?.name ?? offer.customerName}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("common.total")}</dt>
                <dd className="font-semibold text-primary tabular-nums">
                  {formatCurrency(
                    offer.totals?.total ?? (offer as any).total ?? 0,
                    offer.currency,
                    locale,
                  )}
                </dd>
              </div>
            </dl>

            {documentData?.totalInWords ? (
              <dl className="mb-4 rounded-md border border-line-soft bg-page/50 p-4 text-sm">
                <dt className="text-xs text-muted">
                  {t("common.amountInWords")}
                </dt>
                <dd
                  lang={documentLanguage}
                  dir={documentLanguage === "ar" ? "rtl" : "ltr"}
                  className="wrap-anywhere font-medium text-ink"
                >
                  {documentData.totalInWords}
                </dd>
              </dl>
            ) : null}

            <dl
              aria-label={t("offers.list.createdBy")}
              className="mb-4 grid gap-3 rounded-md border border-line-soft bg-page/50 p-4 text-sm sm:grid-cols-2"
            >
              <div>
                <dt className="text-xs text-muted">
                  {t("offers.details.createdBy")}
                </dt>
                <dd className="font-medium text-ink">
                  {offer.createdByName || t("offers.list.unknownUser")}
                </dd>
                <dd className="text-xs text-muted">
                  {t("offers.details.createdAt")}{" "}
                  <bdi dir="ltr" className="tabular-nums">
                    {formatDateTime(offerCreatedAt(offer, versions), locale)}
                  </bdi>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">
                  {t("offers.details.lastModifiedBy")}
                </dt>
                <dd className="font-medium text-ink">
                  {offer.updatedByName || t("offers.list.unknownUser")}
                </dd>
                <dd className="text-xs text-muted">
                  {t("offers.details.lastModifiedAt")}{" "}
                  <bdi dir="ltr" className="tabular-nums">
                    {offer.updatedAt
                      ? formatDateTime(offer.updatedAt, locale)
                      : "—"}
                  </bdi>
                </dd>
              </div>
            </dl>

            <OfferSummary offer={viewOffer?.offer ?? offer} />
          </Card>

          <Card title={t("offers.details.versions")}>
            <VersionHistory versions={versions} currentId={offer.id} />
          </Card>
        </div>

        <aside className="lg:sticky lg:top-20">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">
              {t("offers.builder.preview.title")}
            </h2>
            <DocumentLanguageToggle
              language={documentLanguage}
              onChange={(next) =>
                setLanguageChoice({ offerId: id, language: next })
              }
            />
          </div>
          <div className="max-h-[70dvh] overflow-auto rounded-md border border-line p-3 lg:max-h-[calc(100vh-8rem)]">
            {documentData && (
              <OfferDocumentPreview
                data={documentData}
                language={documentLanguage}
              />
            )}
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={deletion.target !== undefined}
        title={deletion.title}
        message={deletion.message}
        loading={deletion.busy}
        onConfirm={deletion.confirm}
        onClose={() => deletion.setTarget(undefined)}
      />

      <StatusDialog
        open={statusOpen}
        status={offer.status}
        saving={saving}
        onSelect={(status) => void changeStatus(status)}
        onClose={() => setStatusOpen(false)}
      />
    </>
  )
}
