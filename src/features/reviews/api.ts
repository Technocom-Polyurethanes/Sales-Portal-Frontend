import { api } from "../../lib/api/client"
import type { DocumentLanguage } from "../../pdf/PdfLanguageProvider"
import { mapOfferDetail } from "../offers/mappers"
import type { Offer } from "../offers/types"
import type {
  DocumentReviewRecord,
  PrintAuthorizationResult,
  ReviewDecision,
  ReviewQueuePage,
  ReviewStatus,
  ReviewSummary,
} from "./types"

export const reviewsApi = {
  submitOffer(id: string, contentRevision: number): Promise<Offer> {
    return api
      .post<unknown>(`/offers/${id}/submit-review`, { contentRevision })
      .then(mapOfferDetail)
  },

  withdrawOffer(id: string, contentRevision: number): Promise<Offer> {
    return api
      .post<unknown>(`/offers/${id}/withdraw-review`, { contentRevision })
      .then(mapOfferDetail)
  },

  reviewOffer(
    id: string,
    payload: {
      decision: ReviewDecision
      note?: string
      contentRevision: number
      override?: boolean
      overrideReason?: string
    },
  ): Promise<Offer> {
    return api
      .post<unknown>(`/offers/${id}/review`, payload)
      .then(mapOfferDetail)
  },

  listOfferReviews(id: string): Promise<DocumentReviewRecord[]> {
    return api.get<DocumentReviewRecord[]>(`/offers/${id}/reviews`)
  },

  authorizeOfferPrint(
    id: string,
    language?: DocumentLanguage,
  ): Promise<PrintAuthorizationResult> {
    return api.post<PrintAuthorizationResult>(`/offers/${id}/print`, {
      language,
    })
  },

  releaseOffer(id: string, reason?: string): Promise<Offer> {
    return api
      .post<unknown>(`/offers/${id}/release`, { reason })
      .then(mapOfferDetail)
  },

  withdrawOfferRelease(id: string): Promise<Offer> {
    return api.delete<unknown>(`/offers/${id}/release`).then(mapOfferDetail)
  },

  queue(
    params: {
      type?: "all" | "offer" | "purchase_order"
      status?: ReviewStatus
      search?: string
      page?: number
      pageSize?: number
    } = {},
  ): Promise<ReviewQueuePage> {
    return api.get<ReviewQueuePage>("/reviews/queue", {
      type: params.type,
      status: params.status,
      search: params.search?.trim() || undefined,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 20,
    })
  },

  summary(): Promise<ReviewSummary> {
    return api.get<ReviewSummary>("/reviews/summary")
  },
}
