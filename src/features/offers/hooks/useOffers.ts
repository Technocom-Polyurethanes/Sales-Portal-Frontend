import { useAsyncData } from "../../../lib/hooks/useAsyncData"
import { offersApi } from "../api"
import type { OfferListPage, OfferListParams } from "../types"

export function useOffers(params: OfferListParams = {}) {
  const { status, reviewStatus, search, page, pageSize, latestOnly, sortBy, sortDir } = params
  return useAsyncData<OfferListPage>(
    () => offersApi.list({ status, reviewStatus, search, page, pageSize, latestOnly, sortBy, sortDir }),
    [status, reviewStatus, search, page, pageSize, latestOnly, sortBy, sortDir],
    { live: ["offers", "customers"] },
  )
}