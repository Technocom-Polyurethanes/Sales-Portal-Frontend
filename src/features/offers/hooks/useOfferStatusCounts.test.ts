import { describe, expect, it } from "vitest"
import { totalsByStatus } from "./useOfferStatusCounts"

describe("totalsByStatus", () => {
  it("sums every status into the all count", () => {
    expect(totalsByStatus({ draft: 2, issued: 3, accepted: 0, rejected: 1 })).toEqual({
      all: 6,
      draft: 2,
      issued: 3,
      accepted: 0,
      rejected: 1,
    })
  })
})
