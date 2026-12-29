import { normalizeUom } from "../../lib/calculations/uom"
import type { ReviewStatus } from "../reviews/types"
import type { Offer, OfferListItem, OfferStatus } from "./types"

export type RawOfferListItem = Omit<OfferListItem, "status"> & { status: string }
export type RawOfferListPage = { items: RawOfferListItem[]; page: number; pageSize: number; totalCount: number; totalPages: number }

export function mapReviewStatus(status: unknown): ReviewStatus {
  if (typeof status === "number" && Number.isInteger(status)) {
    const byIndex: readonly ReviewStatus[] = [
      "NotSubmitted",
      "PendingReview",
      "Approved",
      "ChangesRequested",
      "Exempt",
    ]
    return byIndex[status] ?? "NotSubmitted"
  }
  const s = String(status ?? "").trim().toLowerCase()
  if (s === "pendingreview" || s === "pending_review" || s === "1")
    return "PendingReview"
  if (s === "approved" || s === "2") return "Approved"
  if (s === "changesrequested" || s === "changes_requested" || s === "3")
    return "ChangesRequested"
  if (s === "exempt" || s === "4") return "Exempt"
  return "NotSubmitted"
}

export function mapOfferStatus(status: unknown): OfferStatus {
  if (typeof status === "number" && Number.isInteger(status)) {
    const byIndex: readonly OfferStatus[] = [
      "draft",
      "issued",
      "accepted",
      "rejected",
    ]
    return byIndex[status] ?? "draft"
  }
  if (status === null || status === undefined || status === "") return "draft"
  const s = String(status).trim().toLowerCase()
  if (s === "issued" || s === "1") return "issued"
  if (s === "accepted" || s === "2") return "accepted"
  if (s === "rejected" || s === "3") return "rejected"
  return "draft"
}

export function mapListItem(raw: RawOfferListItem): OfferListItem {
  const reviewStatus = mapReviewStatus(raw.reviewStatus)
  const isReleased = Boolean(raw.isReleased || raw.releasedAt)
  return {
    ...raw,
    status: mapOfferStatus(raw.status),
    reviewStatus,
    contentRevision: raw.contentRevision ?? 1,
    isReleased,
    issuedWithoutApproval: Boolean(raw.issuedWithoutApproval),
    canPrint: Boolean(raw.canPrint),
    canReview: Boolean(raw.canReview),
  } as OfferListItem
}

export function mapListPage(raw: RawOfferListPage) {
  return {
    ...raw,
    items: raw.items.map(mapListItem),
  }
}

export function mapOfferDetail(raw: any): Offer {
  if (!raw) return raw
  const mapped: any = { ...raw }
  if (mapped.status !== undefined && mapped.status !== null) {
    mapped.status = mapOfferStatus(mapped.status)
  }
  mapped.reviewStatus = mapReviewStatus(mapped.reviewStatus)
  mapped.contentRevision = mapped.contentRevision ?? 1
  mapped.isReleased = Boolean(mapped.isReleased || mapped.releasedAt)
  mapped.issuedWithoutApproval = Boolean(mapped.issuedWithoutApproval)
  mapped.canPrint = Boolean(mapped.canPrint)
  mapped.canReview = Boolean(mapped.canReview)
  if (mapped.documentLanguage && typeof mapped.documentLanguage === "string") {
    mapped.documentLanguage = mapped.documentLanguage.toLowerCase()
  }
  // The list calls the last editor "lastModified*", the detail "updated*": accept both, and never
  // borrow the creator for a missing editor, that is what made the two look identical.
  mapped.updatedByName = mapped.updatedByName ?? mapped.lastModifiedByName ?? null
  mapped.updatedAt = mapped.updatedAt ?? mapped.lastModifiedAt ?? undefined
  // The API sends the delivery mode as "Batches" / "Text"; offers saved before it existed have none.
  mapped.deliveryMode =
    typeof mapped.deliveryMode === "string" && mapped.deliveryMode.toLowerCase() === "text"
      ? "text"
      : "batches"
  mapped.deliveryText = mapped.deliveryText ?? ""
  mapped.deliveryPlace = mapped.deliveryPlace ?? ""
  mapped.paymentTermsText = mapped.paymentTermsText ?? ""
  // Handle backend field names if different
  if (mapped.netAfterDiscount !== undefined && mapped.netBeforeTax === undefined) {
    mapped.netBeforeTax = mapped.netAfterDiscount
  }
  if (mapped.deliveryBatches && !mapped.delivery) {
    mapped.delivery = mapped.deliveryBatches.map((b: any) => ({
      id: b.id,
      batchNumber: b.batchNumber,
      date: b.deliveryDate || b.date,
      allocations: b.allocations || b.items || [],
    }))
  }
  // Normalize line ids
  if (Array.isArray(mapped.lines)) {
    mapped.lines = mapped.lines.map((l: any) => ({
      ...l,
      productId: l.productId || l.materialId,
      materialId: l.materialId || l.productId,
      uom: normalizeUom(l.uom),
      quantity: Number.isFinite(l.quantity) ? l.quantity : undefined,
    }))
  }
  if (Array.isArray(mapped.document?.items)) {
    mapped.document.items = mapped.document.items.map((item: any) => ({
      ...item,
      uom: normalizeUom(item.uom),
      quantity: Number.isFinite(item.quantity) ? item.quantity : undefined,
    }))
  }
  // Normalize delivery
  if (Array.isArray(mapped.delivery)) {
    mapped.delivery = mapped.delivery.map((d: any) => ({
      ...d,
      date: d.date || d.deliveryDate,
      allocations: d.allocations || d.items || [],
    }))
  }
  return mapped as Offer
}
