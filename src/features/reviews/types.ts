export type ReviewStatus =
  | "NotSubmitted"
  | "PendingReview"
  | "Approved"
  | "ChangesRequested"
  | "Exempt"

export type ReviewDecision = "Approve" | "RequestChanges" | "Revoke"

export type DocumentReviewRecord = {
  id: string
  documentType: "offer" | "purchase_order" | string
  documentId: string
  version: number
  action:
    | "submitted"
    | "withdrawn"
    | "approved"
    | "changes_requested"
    | "revoked"
    | "invalidated"
    | string
  actorUserId?: string | null
  actorName: string
  note?: string | null
  contentRevision: number
  createdAt: string
}

export type PrintAuthorizationResult = {
  reviewStatus: ReviewStatus
  released: boolean
}

export type ReviewQueueItem = {
  type: "offer" | "purchase_order"
  id: string
  reference: string
  partyName: string
  total: number
  currency: string
  version: number
  documentStatus: string
  reviewStatus: ReviewStatus
  released: boolean
  issuedWithoutApproval: boolean
  submittedByName?: string | null
  submittedForReviewAt?: string | null
  reviewedByName?: string | null
  reviewedAt?: string | null
  contentRevision: number
}

export type ReviewQueuePage = {
  items: ReviewQueueItem[]
  page: number
  pageSize: number
  totalCount: number
  totalPages?: number
}

export type ReviewSummary = {
  pending: number
  changesRequested: number
  approvedThisMonth: number
}
