import { ApiError } from "../lib/api/types"
import { roleCan } from "../features/account/permissions"
import type { Offer } from "../features/offers/types"
import type {
  DocumentReviewRecord,
  ReviewDecision,
  ReviewStatus,
} from "../features/reviews/types"
import {
  db,
  findCustomer,
  findOffer,
  offerVersions,
  sessionAccount,
} from "./db"
import type { Route } from "./transport"

export type MockOfferMeta = Offer & {
  createdByUserId?: string
  submittedByUserId?: string
  reviewedByUserId?: string
  releasedByUserId?: string
}

function ownerUserId(offer: Offer): string | undefined {
  const meta = offer as MockOfferMeta
  if (meta.createdByUserId) return meta.createdByUserId
  if (!offer.createdByName) return undefined
  return db.accounts.find((a) => a.fullName === offer.createdByName)?.id
}

function isLatestInChain(offer: Offer): boolean {
  const versions = offerVersions(offer.id)
  if (versions.length === 0) return true
  return offer.version >= versions[versions.length - 1].version
}

export function offerReviewFields(offer: Offer) {
  const account = sessionAccount()
  const reviewStatus: ReviewStatus = offer.reviewStatus ?? (offer.status === "draft" ? "NotSubmitted" : "Exempt")
  const isReleased = Boolean(offer.releasedAt)
  const issuedWithoutApproval =
    (offer.status !== "draft" &&
      reviewStatus !== "Approved" &&
      reviewStatus !== "Exempt") ||
    isReleased
  const canPrint =
    account.role === "Admin" ||
    reviewStatus === "Approved" ||
    reviewStatus === "Exempt" ||
    isReleased
  const creatorId = ownerUserId(offer)
  const submittedById = (offer as MockOfferMeta).submittedByUserId
  const canReview =
    (isLatestInChain(offer) || issuedWithoutApproval) &&
    (account.role === "Admin" || account.role === "Reviewer") &&
    (account.role === "Admin" ||
      (account.id !== creatorId && account.id !== submittedById))

  return {
    reviewStatus,
    contentRevision: offer.contentRevision ?? 1,
    reviewedByName: offer.reviewedByName ?? null,
    reviewedAt: offer.reviewedAt ?? null,
    reviewNotes: offer.reviewNotes ?? null,
    submittedByName: offer.submittedByName ?? null,
    submittedForReviewAt: offer.submittedForReviewAt ?? null,
    releasedAt: offer.releasedAt ?? null,
    releasedByName: offer.releasedByName ?? null,
    releaseReason: offer.releaseReason ?? null,
    isReleased,
    issuedWithoutApproval,
    canPrint,
    canReview,
  }
}

function enrichedOffer(offer: Offer): Offer {
  return {
    ...offer,
    customerName: findCustomer(offer.customerId)?.name ?? offer.customerName,
    ...offerReviewFields(offer),
  }
}

function rootIdFor(offer: Offer): string {
  return offer.rootOfferId ?? offerVersions(offer.id)[0]?.id ?? offer.id
}

function addHistory(
  offer: Offer,
  action: DocumentReviewRecord["action"],
  note?: string | null,
) {
  const account = sessionAccount()
  db.documentReviews.unshift({
    id: `rev-${Date.now()}-${db.documentReviews.length + 1}`,
    documentType: "offer",
    documentId: offer.id,
    version: offer.version,
    action,
    actorUserId: account.id,
    actorName: account.fullName,
    note: note ?? null,
    contentRevision: offer.contentRevision ?? 1,
    createdAt: new Date().toISOString(),
  })
}

export function invalidateOfferReviewOnEdit(offer: Offer) {
  const currentStatus: ReviewStatus = offer.reviewStatus ?? "NotSubmitted"
  offer.contentRevision = (offer.contentRevision ?? 1) + 1
  offer.releasedAt = undefined
  offer.releasedByName = undefined
  offer.releaseReason = undefined
  ;(offer as MockOfferMeta).releasedByUserId = undefined

  if (
    currentStatus === "PendingReview" ||
    currentStatus === "Approved" ||
    currentStatus === "Exempt"
  ) {
    offer.reviewStatus = "NotSubmitted"
    offer.reviewedByName = undefined
    offer.reviewedAt = undefined
    offer.reviewNotes = undefined
    ;(offer as MockOfferMeta).reviewedByUserId = undefined
    addHistory(offer, "invalidated")
  }
}

export const reviewRoutes: Route[] = [
  {
    method: "POST",
    segments: ["offers", ":id", "submit-review"],
    handle: ({ params, body }) => {
      if (!roleCan(sessionAccount().role, "offers.write")) {
        throw new ApiError("Forbidden", 403)
      }
      const offer = findOffer(params[0]) as MockOfferMeta | undefined
      if (!offer) throw new ApiError("Offer not found", 404)
      if (offer.status !== "draft") {
        throw new ApiError("Only draft offers can be submitted for review.", 409, {
          code: "review.invalid_status",
        })
      }
      if (!isLatestInChain(offer)) {
        throw new ApiError("Only the latest version can be submitted.", 409, {
          code: "review.not_latest",
        })
      }
      const rev = (body as { contentRevision?: number } | undefined)?.contentRevision
      if (rev !== (offer.contentRevision ?? 1)) {
        throw new ApiError("The offer was modified. Refresh and try again.", 409, {
          code: "review.stale",
        })
      }
      if (!offer.lines || offer.lines.length === 0) {
        throw new ApiError("At least one line is required to submit for review.", 400)
      }

      const account = sessionAccount()
      offer.reviewStatus = "PendingReview"
      offer.submittedForReviewAt = new Date().toISOString()
      offer.submittedByName = account.fullName
      offer.submittedByUserId = account.id
      addHistory(offer, "submitted")
      return enrichedOffer(offer)
    },
  },
  {
    method: "POST",
    segments: ["offers", ":id", "withdraw-review"],
    handle: ({ params, body }) => {
      if (!roleCan(sessionAccount().role, "offers.write")) {
        throw new ApiError("Forbidden", 403)
      }
      const offer = findOffer(params[0])
      if (!offer) throw new ApiError("Offer not found", 404)
      if (offer.reviewStatus !== "PendingReview") {
        throw new ApiError("Only offers awaiting review can be withdrawn.", 409)
      }
      const rev = (body as { contentRevision?: number } | undefined)?.contentRevision
      if (rev !== (offer.contentRevision ?? 1)) {
        throw new ApiError("The offer was modified.", 409, { code: "review.stale" })
      }
      offer.reviewStatus = "NotSubmitted"
      addHistory(offer, "withdrawn")
      return enrichedOffer(offer)
    },
  },
  {
    method: "POST",
    segments: ["offers", ":id", "review"],
    handle: ({ params, body }) => {
      const account = sessionAccount()
      if (!roleCan(account.role, "reviews.act")) {
        throw new ApiError("Forbidden", 403)
      }
      const offer = findOffer(params[0]) as MockOfferMeta | undefined
      if (!offer) throw new ApiError("Offer not found", 404)

      const payload = (body ?? {}) as {
        decision: ReviewDecision
        note?: string
        contentRevision: number
        override?: boolean
      }
      if (payload.override && account.role !== "Admin") {
        throw new ApiError("Admin override required.", 403, {
          code: "admin.override_required",
        })
      }
      if (payload.contentRevision !== (offer.contentRevision ?? 1)) {
        throw new ApiError("The offer changed. Refresh and review again.", 409, {
          code: "review.stale",
        })
      }

      const isSelf =
        account.id === ownerUserId(offer) || account.id === offer.submittedByUserId
      if (isSelf && account.role !== "Admin") {
        throw new ApiError("You cannot review your own offer.", 403, {
          code: "review.self_review",
        })
      }

      const note = payload.note?.trim() || null
      if ((payload.decision === "RequestChanges" || payload.decision === "Revoke") && !note) {
        throw new ApiError("A review note is required.", 400)
      }

      const fields = offerReviewFields(offer)
      if (payload.decision === "Approve") {
        if (isSelf && !payload.override) {
          throw new ApiError("Confirm self-approval override.", 409, {
            code: "review.self_approval",
          })
        }
        if (
          offer.reviewStatus !== "PendingReview" &&
          !fields.issuedWithoutApproval &&
          !payload.override
        ) {
          throw new ApiError("Only offers awaiting review can be approved.", 409)
        }
        offer.reviewStatus = "Approved"
        offer.reviewedByName = account.fullName
        offer.reviewedByUserId = account.id
        offer.reviewedAt = new Date().toISOString()
        offer.reviewNotes = note
        offer.releasedAt = undefined
        offer.releasedByName = undefined
        offer.releaseReason = undefined
        addHistory(offer, "approved", note)
      } else if (payload.decision === "RequestChanges") {
        if (offer.reviewStatus !== "PendingReview") {
          throw new ApiError("Offer is not awaiting review.", 409)
        }
        offer.reviewStatus = "ChangesRequested"
        offer.reviewedByName = account.fullName
        offer.reviewedByUserId = account.id
        offer.reviewedAt = new Date().toISOString()
        offer.reviewNotes = note
        addHistory(offer, "changes_requested", note)
      } else if (payload.decision === "Revoke") {
        if (offer.reviewStatus !== "Approved") {
          throw new ApiError("Offer is not approved.", 409)
        }
        if (offer.status !== "draft" && !payload.override) {
          throw new ApiError("Approval cannot be revoked after the offer is issued.", 409, {
            code: "review.already_issued",
          })
        }
        offer.reviewStatus = "ChangesRequested"
        offer.reviewedByName = account.fullName
        offer.reviewedByUserId = account.id
        offer.reviewedAt = new Date().toISOString()
        offer.reviewNotes = note
        addHistory(offer, "revoked", note)
      }

      return enrichedOffer(offer)
    },
  },
  {
    method: "GET",
    segments: ["offers", ":id", "reviews"],
    handle: ({ params }) => {
      const offer = findOffer(params[0])
      if (!offer) throw new ApiError("Offer not found", 404)
      const rootId = rootIdFor(offer)
      return db.documentReviews.filter((r) => {
        const doc = findOffer(r.documentId)
        return doc ? rootIdFor(doc) === rootId : r.documentId === offer.id
      })
    },
  },
  {
    method: "POST",
    segments: ["offers", ":id", "print"],
    handle: ({ params }) => {
      const offer = findOffer(params[0])
      if (!offer) throw new ApiError("Offer not found", 404)
      const fields = offerReviewFields(offer)
      if (!fields.canPrint) {
        throw new ApiError(
          "This offer must be reviewed and approved before printing.",
          403,
          { code: "review.required" },
        )
      }
      return {
        reviewStatus: fields.reviewStatus,
        released: fields.isReleased,
      }
    },
  },
  {
    method: "POST",
    segments: ["offers", ":id", "release"],
    handle: ({ params, body }) => {
      const account = sessionAccount()
      if (account.role !== "Admin") {
        throw new ApiError("Forbidden", 403)
      }
      const offer = findOffer(params[0]) as MockOfferMeta | undefined
      if (!offer) throw new ApiError("Offer not found", 404)
      offer.releasedAt = new Date().toISOString()
      offer.releasedByName = account.fullName
      offer.releasedByUserId = account.id
      offer.releaseReason = (body as { reason?: string } | undefined)?.reason?.trim() || null
      return enrichedOffer(offer)
    },
  },
  {
    method: "DELETE",
    segments: ["offers", ":id", "release"],
    handle: ({ params }) => {
      const account = sessionAccount()
      if (account.role !== "Admin") {
        throw new ApiError("Forbidden", 403)
      }
      const offer = findOffer(params[0]) as MockOfferMeta | undefined
      if (!offer) throw new ApiError("Offer not found", 404)
      offer.releasedAt = undefined
      offer.releasedByName = undefined
      offer.releasedByUserId = undefined
      offer.releaseReason = undefined
      return enrichedOffer(offer)
    },
  },
  {
    method: "GET",
    segments: ["reviews", "queue"],
    handle: ({ query }) => {
      const account = sessionAccount()
      if (!roleCan(account.role, "reviews.view")) {
        throw new ApiError("Forbidden", 403)
      }
      const statusFilter = query.status ? String(query.status) : undefined
      const search = String(query.search ?? "").toLowerCase()
      const items = db.offers
        .filter((offer) => {
          const fields = offerReviewFields(offer)
          const relevant = isLatestInChain(offer) || fields.issuedWithoutApproval
          if (!relevant) return false
          if (account.role === "Sales" && ownerUserId(offer) !== account.id) {
            return false
          }
          if (statusFilter) {
            if (statusFilter === "PendingReview") {
              return fields.reviewStatus === "PendingReview" || fields.issuedWithoutApproval
            }
            return fields.reviewStatus === statusFilter
          }
          return (
            fields.reviewStatus === "PendingReview" ||
            fields.reviewStatus === "ChangesRequested" ||
            fields.issuedWithoutApproval
          )
        })
        .filter((offer) =>
          !search ||
          `${offer.reference} ${offer.customerName}`.toLowerCase().includes(search),
        )
        .map((offer) => {
          const fields = offerReviewFields(offer)
          return {
            type: "offer" as const,
            id: offer.id,
            reference: offer.reference,
            partyName: findCustomer(offer.customerId)?.name ?? offer.customerName,
            total: offer.totals.total,
            currency: offer.currency,
            version: offer.version,
            documentStatus: offer.status,
            reviewStatus: fields.reviewStatus,
            released: fields.isReleased,
            issuedWithoutApproval: fields.issuedWithoutApproval,
            submittedByName: fields.submittedByName,
            submittedForReviewAt: fields.submittedForReviewAt,
            reviewedByName: fields.reviewedByName,
            reviewedAt: fields.reviewedAt,
            contentRevision: fields.contentRevision,
          }
        })
      return {
        items,
        page: 1,
        pageSize: 20,
        totalCount: items.length,
        totalPages: 1,
      }
    },
  },
  {
    method: "GET",
    segments: ["reviews", "summary"],
    handle: () => {
      const account = sessionAccount()
      if (!roleCan(account.role, "reviews.view")) {
        throw new ApiError("Forbidden", 403)
      }
      const visible = db.offers.filter(
        (o) => account.role !== "Sales" || ownerUserId(o) === account.id,
      )
      return {
        pending: visible.filter((o) => {
          const f = offerReviewFields(o)
          return f.reviewStatus === "PendingReview" || f.issuedWithoutApproval
        }).length,
        changesRequested: visible.filter(
          (o) => offerReviewFields(o).reviewStatus === "ChangesRequested",
        ).length,
        approvedThisMonth: visible.filter(
          (o) => offerReviewFields(o).reviewStatus === "Approved",
        ).length,
      }
    },
  },
]
