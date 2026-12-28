import { api } from "../../lib/api/client"

import { invalidate } from "../../lib/cache/queryCache"

import type {
  Offer,
  OfferStatus,
  OfferListItem,
  OfferListPage,
  OfferListParams,
} from "./types"

import {
  mapListItem,
  mapListPage,
  mapOfferDetail,
  type RawOfferListItem,
  type RawOfferListPage,
} from "./mappers"

type RawNextSequenceResponse = number | {
  suggestedSequence?: number
  suggestedReference?: string
  isFirstDocument?: boolean
  // Legacy fields kept for compatibility with the old endpoint shape.
  isFirstOffer?: boolean
  sequence?: number
  nextSequence?: number
  serialNumber?: number
}

export type NextSequenceResult = {
  sequence: number
  reference: string
  isFirstDocument: boolean
}

const idempotencyOptions = (key?: string) =>
  key ? { headers: { "Idempotency-Key": key } } : undefined

export const offersApi = {
  async list(
    params: OfferListParams & {
      latestOnly?: boolean

      sortBy?: string

      sortDir?: string
    } = {},
  ): Promise<OfferListPage> {
    const raw = await api.get<RawOfferListPage>("/offers", {
      // "all" is a UI-only value: the backend enum has no "all", so omit it

      status:
        params.status && params.status !== "all"
          ? params.status as any
          : undefined,

      reviewStatus: params.reviewStatus,

      search: params.search?.trim() || undefined,

      page: params.page ?? 1,

      pageSize: params.pageSize ?? 20,

      latestOnly: (params as any).latestOnly,

      sortBy: (params as any).sortBy,

      sortDir: (params as any).sortDir,
    } as any)

    return mapListPage(raw as any)
  },

  async get(id: string): Promise<Offer> {
    const raw = await api.get<any>(`/offers/${id}`)

    return mapOfferDetail(raw)
  },

  create(offer: any, idempotencyKey?: string): Promise<Offer> {
    return api
      .post<any>("/offers", offer, idempotencyOptions(idempotencyKey))
      .then((res) => {
        // Customer directory aggregates (offers count, total value, last offer) just changed.

        invalidate("customers")

        return mapOfferDetail(res)
      })
  },

  update(id: string, offer: any): Promise<Offer> {
    return api.put<any>(`/offers/${id}`, offer).then((res) => {
      // Customer directory aggregates (offers count, total value, last offer) just changed.

      invalidate("customers")

      return mapOfferDetail(res)
    })
  },

  revise(id: string, data?: any, idempotencyKey?: string): Promise<Offer> {
    return api
      .post<any>(`/offers/${id}/revise`, data, idempotencyOptions(idempotencyKey))
      .then((res) => {
        // Customer directory aggregates (offers count, total value, last offer) just changed.

        invalidate("customers")

        return mapOfferDetail(res)
      })
  },

  setStatus(
    id: string,
    status: OfferStatus,
    options?: { override?: boolean; overrideReason?: string },
  ): Promise<Offer> {
    return api

      .patch<any>(`/offers/${id}/status`, {
        status,
        ...(options?.override ? { override: true } : {}),
        ...(options?.overrideReason
          ? { overrideReason: options.overrideReason }
          : {}),
      })

      .then((res) => mapOfferDetail(res))
  },

  async delete(id: string): Promise<void> {
    await api.delete<void>(`/offers/${id}`)

    invalidate("customers")
  },

  /**
   * The next free sequence for the given offer type and issue date year.
   * `isFirstDocument` is true while no document of that kind exists, the only
   * time the user may choose the starting number.
   */
  async nextSequence(
    offerType: "Loc" | "Int" = "Loc",
    issueDate?: string,
  ): Promise<NextSequenceResult> {
    const res = await api.get<RawNextSequenceResponse>("/offers/next-sequence", {
      offerType,
      ...(issueDate ? { issueDate } : {}),
    })

    if (typeof res === "number") {
      return { sequence: res, reference: "", isFirstDocument: false }
    }

    return {
      sequence:
        res?.suggestedSequence ??
        res?.sequence ??
        res?.nextSequence ??
        res?.serialNumber ??
        1,
      reference: res?.suggestedReference ?? "",
      isFirstDocument: (res?.isFirstDocument ?? res?.isFirstOffer) === true,
    }
  },

  /** The offer and every version created from it, newest first. */

  async versions(id: string): Promise<OfferListItem[]> {
    const rows = await api.get<RawOfferListItem[]>(`/offers/${id}/versions`)

    return rows.map(mapListItem)
  },

  calculate(draft: any): Promise<any> {
    return api.post<any>("/offers/calculate", draft)
  },
}
