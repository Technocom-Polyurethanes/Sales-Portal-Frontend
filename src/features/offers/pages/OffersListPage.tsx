import { useEffect, useState } from "react"

import { useNavigate, useSearchParams } from "react-router-dom"

import Button from "../../../components/ui/Button"

import ConfirmDialog from "../../../components/ui/ConfirmDialog"

import Icon from "../../../components/ui/Icon"

import PageHeader from "../../../app/layout/PageHeader"

import PagedCards from "../../../components/PagedCards"

import Select from "../../../components/ui/Select"

import { useTranslation } from "../../../i18n/I18nProvider"

import { useDelete } from "../../../lib/hooks/useDelete"

import { usePermissions } from "../../account/hooks/usePermissions"

import type { ReviewStatus } from "../../reviews/types"

import { offersApi } from "../api"

import OfferCard from "../components/OfferCard"

import { useOffers } from "../hooks/useOffers"

import { useOfferStatusCounts } from "../hooks/useOfferStatusCounts"

import type { OfferListItem, OfferStatus } from "../types"

/** Twelve cards fill whole rows of the one, two and three column grid. */

const OFFERS_PAGE_SIZE = 9

const STATUS_FILTERS: (OfferStatus | "all")[] = [
  "all",

  "draft",

  "issued",

  "accepted",

  "rejected",
]

const REVIEW_STATUS_FILTERS: ReviewStatus[] = [
  "NotSubmitted",
  "PendingReview",
  "ChangesRequested",
  "Approved",
  "Exempt",
]

export default function OffersListPage() {
  const { t } = useTranslation()

  const { can } = usePermissions()

  const canWrite = can("offers.write")

  const canDelete = can("offers.delete")

  const navigate = useNavigate()

  const [searchParams, setSearchParams] = useSearchParams()

  const statusParam = searchParams.get("status") as OfferStatus | null

  const initialStatus =
    statusParam && STATUS_FILTERS.includes(statusParam) ? statusParam : "all"

  const [status, setStatus] = useState<OfferStatus | "all">(initialStatus)

  const reviewParam = searchParams.get("reviewStatus") as ReviewStatus | null

  const initialReview =
    reviewParam && REVIEW_STATUS_FILTERS.includes(reviewParam)
      ? reviewParam
      : "all"

  const [reviewStatus, setReviewStatus] = useState<ReviewStatus | "all">(
    initialReview,
  )

  useEffect(() => {
    const sp = searchParams.get("status") as OfferStatus | null

    if (sp && STATUS_FILTERS.includes(sp)) {
      if (sp !== status) setStatus(sp)
    } else if (!sp && status !== "all") {
      setStatus("all")
    }

    const rp = searchParams.get("reviewStatus") as ReviewStatus | null
    if (rp && REVIEW_STATUS_FILTERS.includes(rp)) {
      if (rp !== reviewStatus) setReviewStatus(rp)
    } else if (!rp && reviewStatus !== "all") {
      setReviewStatus("all")
    }
  }, [searchParams, status, reviewStatus])

  const handleStatusChange = (value: OfferStatus | "all") => {
    setStatus(value)

    const next = new URLSearchParams(searchParams)

    if (value === "all") next.delete("status")
    else next.set("status", value)

    setSearchParams(next, { replace: true })
  }

  const handleReviewStatusChange = (value: ReviewStatus | "all") => {
    setReviewStatus(value)

    const next = new URLSearchParams(searchParams)

    if (value === "all") next.delete("reviewStatus")
    else next.set("reviewStatus", value)

    setSearchParams(next, { replace: true })
  }

  const search = searchParams.get("search") ?? ""

  const [page, setPage] = useState(1)

  const { data, loading, error, reload, refresh } = useOffers({
    status,

    reviewStatus: reviewStatus === "all" ? undefined : reviewStatus,

    search,

    page,

    pageSize: OFFERS_PAGE_SIZE,

    // Sequence desc: newest/highest offer number first (e.g. 0402-2026 before 0401-2026).
    sortBy: "serialNumber",

    sortDir: "desc",
  })

  const counts = useOfferStatusCounts(search)

  const deletion = useDelete({
    remove: (offer: OfferListItem) => offersApi.delete(offer.id),

    name: (offer: OfferListItem) => offer.reference,

    onDeleted: () => {
      refresh()

      counts.refresh()
    },

    message: (name) => t("offers.deleteMessage", { name }),

    success: (name) => t("offers.deleted", { name }),
  })

  // A new filter or search starts again from the first page.

  useEffect(() => {
    setPage(1)
  }, [status, reviewStatus, search])

  const setSearch = (value: string) => {
    const next = new URLSearchParams(searchParams)

    if (value) next.set("search", value)
    else next.delete("search")

    setSearchParams(next, { replace: true })
  }

  const hasActiveFilters =
    search.trim() !== "" || status !== "all" || reviewStatus !== "all"

  return (
    <>
      <PageHeader
        title={t("offers.list.title")}
        subtitle={t("offers.list.subtitle")}
        eyebrow={
          data ? t("offers.list.count", { count: data.totalCount }) : undefined
        }
        action={
          canWrite ? (
            <Button
              variant="primary"
              icon={<Icon name="plus" size={18} />}
              onClick={() => navigate("/offers/new")}
            >
              {t("offers.list.create")}
            </Button>
          ) : undefined
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {STATUS_FILTERS.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => handleStatusChange(option)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
              status === option
                ? "border-primary bg-primary-soft text-primary"
                : "border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            {t(`offers.status.${option}`)}
            <span
              aria-hidden={!counts.data}
              className={`inline-block min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] tabular-nums ${
                status === option ? "bg-primary/10" : "bg-surface-soft"
              }`}
            >
              {counts.data ? counts.data[option] : "…"}
            </span>
          </button>
        ))}

        <div className="w-full sm:ms-auto sm:w-52">
          <Select
            aria-label={t("reviews.filterLabel")}
            value={reviewStatus}
            onChange={(event) =>
              handleReviewStatusChange(
                event.target.value as ReviewStatus | "all",
              )
            }
          >
            <option value="all">{t("reviews.filterAll")}</option>
            {REVIEW_STATUS_FILTERS.map((value) => (
              <option key={value} value={value}>
                {t(`reviews.badges.${value}`)}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <PagedCards
        data={data}
        loading={loading}
        error={error}
        rowKey={(offer) => offer.id}
        renderCard={(offer) => (
          <OfferCard
            offer={offer}
            onOpen={(item) => navigate(`/offers/${item.id}`)}
            onDelete={canDelete ? deletion.setTarget : undefined}
          />
        )}
        onPageChange={setPage}
        onRetry={reload}
        query={search}
        onClearSearch={() => setSearch("")}
        onClearFilters={() => {
          setStatus("all")
          setReviewStatus("all")
          const next = new URLSearchParams(searchParams)
          next.delete("status")
          next.delete("reviewStatus")
          setSearchParams(next, { replace: true })
        }}
        hasFilters={hasActiveFilters}
        createLabel={canWrite ? t("offers.list.create") : undefined}
        onCreate={canWrite ? () => navigate("/offers/new") : undefined}
        emptyTitle={t("offers.list.empty")}
        emptyDescription={t("offers.list.subtitle")}
        skeletonCount={OFFERS_PAGE_SIZE}
      />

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
