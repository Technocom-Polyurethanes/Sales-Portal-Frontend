import { useAsyncData } from "../../../lib/hooks/useAsyncData"
import { offersApi } from "../api"
import { OFFER_STATUSES, type OfferStatus } from "../types"

export type OfferStatusCounts = Record<OfferStatus | "all", number>

/** Total of each status plus "all"; the statuses partition the offers, so "all" is their sum. */
export function totalsByStatus(counts: Record<OfferStatus, number>): OfferStatusCounts {
  return {
    all: OFFER_STATUSES.reduce((sum, status) => sum + counts[status], 0),
    ...counts,
  }
}

/** How many offers each filter would show, with the same search as the list. */
export function useOfferStatusCounts(search: string) {
  return useAsyncData<OfferStatusCounts>(
    async () => {
      const pages = await Promise.all(
        OFFER_STATUSES.map((status) =>
          offersApi.list({ status, search, pageSize: 1 }),
        ),
      )
      const counts = {} as Record<OfferStatus, number>
      OFFER_STATUSES.forEach((status, index) => {
        counts[status] = pages[index].totalCount
      })
      return totalsByStatus(counts)
    },
    [search],
    { live: ["offers"] },
  )
}
