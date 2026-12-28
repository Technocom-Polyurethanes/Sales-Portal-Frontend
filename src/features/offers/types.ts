import type { PackagingLine } from "../../lib/calculations/packaging"
import type { Totals } from "../../lib/calculations/tax"
import type { OfferUom } from "../../lib/calculations/uom"
import type { DocumentLanguage } from "../../pdf/PdfLanguageProvider"
import type { ReviewStatus } from "../reviews/types"

export type OfferStatus = "draft" | "issued" | "accepted" | "rejected"

export const OFFER_STATUSES: OfferStatus[] = [
  "draft",
  "issued",
  "accepted",
  "rejected",
]

/** One priced material line of an offer. */
export type OfferLine = {
  id: string
  productId?: string
  materialId?: string
  materialName: string
  materialCode?: string
  category: string
  packaging: PackagingLine[]
  quantityKg: number
  /** Missing on older offers: kilograms. */
  uom?: OfferUom
  /** Billed quantity in `uom`; missing on older offers means `quantityKg`. */
  quantity?: number
  ratePerKg: number
  discountPercent: number
  amount: number
  showSpecifications?: boolean
}

/** A material line while it is being edited in the builder. */
export type OfferDraftLine = {
  id: string
  productId?: string
  materialId?: string
  materialName: string
  materialCode?: string
  category: string
  /** Missing on older drafts: kilograms. */
  uom?: OfferUom
  ratePerKg: number
  discountPercent: number
  packaging: PackagingLine[]
}

export type OfferType = "Loc" | "Int"

/** How delivery is described: dated batches built from the packages, or free text. */
export type DeliveryMode = "batches" | "text"

/** Longest free text the API accepts for each block (mirrors OfferTextLimits in the backend). */
export const TEXT_LIMITS = {
  deliveryText: 1000,
  deliveryPlace: 300,
  paymentTermsText: 800,
} as const

/** The state of the offer while it is being built. */
export type OfferDraft = {
  /** Local or International offer type. */
  offerType: OfferType
  /** Sequence number of the reference. Suggested automatically, editable for a new offer. */
  sequence: number
  /** Fixed year segment of the reference; never derived from the issue date. */
  sequenceYear: number
  /** Generated from the offer type, the sequence and the user initials; never typed. */
  reference: string
  customerId: string
  /** Contact person printed in the "Attention" line, editable per offer. */
  attention: string
  /** Arabic contact person, printed on the Arabic document. Empty hides it. */
  attentionAr?: string
  /** Customer tax ID, editable per offer. */
  taxId?: string
  issueDate: string
  currency: string
  paymentTermId: string
  /** Days the offer stays valid from the issue date, 0 hides the row. */
  validityDays: number
  lines: OfferDraftLine[]
  taxPercent: number
  otherTaxEnabled: boolean
  /** Fixed at 1% while the deduction is enabled, 0 otherwise. */
  otherTaxPercent: number
  /** Bank accounts printed on the document; an empty selection is not allowed. */
  bankAccountIds: string[]
  /** Order discount percentage applied to the subtotal. */
  orderDiscountPercent: number
  /** Batches uses `delivery`, text uses `deliveryText` instead. */
  deliveryMode: DeliveryMode
  delivery: DeliveryBatch[]
  /** Free delivery wording, printed only when the delivery mode is text. */
  deliveryText: string
  /** Where the goods are handed over. Empty hides the block. */
  deliveryPlace: string
  /** Extra payment conditions printed under the selected payment term. */
  paymentTermsText: string
  notes: string
  documentLanguage: DocumentLanguage
  /** Sent once per draft so a retried save cannot create a second offer. */
  idempotencyKey?: string
}

/** Packages of one material scheduled in a delivery batch. */
export type DeliveryAllocation = {
  productId?: string
  materialId?: string
  packagingRowId?: string
  packageTypeId?: string
  packageTypeName?: string
  weightPerPackageKg?: number
  packages: number
}

/** A delivery batch with the packages allocated per material. */
export type DeliveryBatch = {
  id: string
  batchNumber: number
  date: string
  allocations: DeliveryAllocation[]
}

/**
 * One line of the stored document snapshot. The API sends a stored offer's lines without
 * names, category or amounts; those are only here.
 */
export type OfferSnapshotItem = {
  offerLineId?: string
  materialId?: string
  materialName?: string
  materialCode?: string
  category?: string
  quantityKg?: number
  uom?: OfferUom
  quantity?: number
  amount?: number
  packaging?: { packageTypeId?: string; packageTypeName?: string }[]
}

export type Offer = {
  id: string
  reference: string
  /** Fixed numbering year of the offer; 0 or omitted on legacy rows. */
  sequenceYear?: number
  customerId: string
  customerName: string
  /** Local or International offer type. */
  offerType: OfferType
  /** Contact person printed in the "Attention" line of the document. */
  attention: string
  /** Arabic contact person, printed on the Arabic document. */
  attentionAr?: string
  /** Customer tax ID. */
  taxId?: string
  issueDate: string
  dueDate: string
  currency: string
  paymentTermId: string
  /** Days the offer stays valid from the issue date. */
  validityDays?: number
  lines: OfferLine[]
  /** Missing on offers saved before the delivery modes existed, which means batches. */
  deliveryMode?: DeliveryMode
  delivery: DeliveryBatch[]
  deliveryText?: string
  deliveryPlace?: string
  paymentTermsText?: string
  taxPercent: number
  otherTaxEnabled: boolean
  otherTaxName: string
  otherTaxPercent: number
  /** Selected bank accounts; null for offers saved before per-offer selection existed. */
  bankAccountIds?: string[] | null
  orderDiscount: number
  /** Order discount percentage applied to the subtotal. */
  orderDiscountPercent: number
  extraExpenses: number
  advancePayment: number
  notes: string
  status: OfferStatus
  reviewStatus?: ReviewStatus
  contentRevision?: number
  reviewedByName?: string | null
  reviewedAt?: string | null
  reviewNotes?: string | null
  submittedByName?: string | null
  submittedForReviewAt?: string | null
  releasedAt?: string | null
  releasedByName?: string | null
  releaseReason?: string | null
  isReleased?: boolean
  issuedWithoutApproval?: boolean
  canPrint?: boolean
  canReview?: boolean
  version: number
  /** Set when the offer is a new version of an earlier offer. */
  parentOfferId?: string
  /** Shared by every version of the offer, it stays the same when the reference changes. */
  rootOfferId?: string
  totals: Totals
  documentLanguage: DocumentLanguage
  /** The stored document snapshot, it carries the names the line DTOs do not. */
  document?: {
    items?: OfferSnapshotItem[]
    bankAccounts?: { accountNumber: string }[]
  }
  /** Who created the offer and when: set by the server, never typed. */
  createdByName?: string | null
  /** When this version was created. Every version has its own date. */
  createdAt: string
  /** When the first version (v1) was created: the creation date of the offer itself. */
  rootCreatedAt?: string
  /** Who saved the offer last (a new version, a status change) and when. */
  updatedByName?: string | null
  updatedAt?: string
}

export type OfferListItem = {
  id: string
  reference: string
  serialNumber: number
  /** Fixed numbering year of the offer; 0 or omitted on legacy rows. */
  sequenceYear?: number
  version: number
  /** Shared by every version of the offer. */
  rootOfferId?: string
  customerId: string
  customerName: string
  customerNameAr: string | null
  issueDate: string
  dueDate: string
  currency: string
  status: OfferStatus // lowercased by the mapper below
  reviewStatus?: ReviewStatus
  contentRevision?: number
  reviewedByName?: string | null
  reviewedAt?: string | null
  reviewNotes?: string | null
  submittedByName?: string | null
  submittedForReviewAt?: string | null
  releasedAt?: string | null
  releasedByName?: string | null
  releaseReason?: string | null
  isReleased?: boolean
  issuedWithoutApproval?: boolean
  canPrint?: boolean
  canReview?: boolean
  total: number
  createdByName: string | null
  /** When this version was created. Every version has its own date. */
  createdAt: string
  /** When the first version (v1) was created: the creation date of the offer itself. */
  rootCreatedAt?: string
  updatedAt: string
  lastModifiedByName?: string | null
  lastModifiedAt?: string
}

export type OfferListPage = {
  items: OfferListItem[]
  page: number
  pageSize: number
  totalCount: number
  totalPages: number
}

export type OfferListParams = {
  status?: OfferStatus | "all"
  reviewStatus?: ReviewStatus
  search?: string
  page?: number
  pageSize?: number
  latestOnly?: boolean
  sortBy?: string
  sortDir?: string
}

/** Payload used when a new offer is issued. */
export type CreateOfferInput = Omit<Offer, "id" | "createdAt" | "totals" | "status" | "version">
