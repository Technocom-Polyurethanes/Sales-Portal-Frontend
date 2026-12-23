import { afterEach, describe, expect, it } from "vitest"

import type { Offer, OfferListPage } from "../features/offers/types"
import { db, nextOfferSequence, nextSequence } from "./db"
import { createMockTransport } from "./transport"

const mockTransport = createMockTransport()

const originalOffers = structuredClone(db.offers)
const originalSessionUserId = db.session.userId

afterEach(() => {
  db.offers.splice(0, db.offers.length, ...structuredClone(originalOffers))
  db.session.userId = originalSessionUserId
})

describe("nextSequence", () => {
  it("starts at 100001 when no numeric code exists", () => {
    expect(nextSequence([])).toBe(100001)
  })

  it("returns the highest numeric sequence plus one", () => {
    expect(nextSequence(["100001", "100009", "100004"])).toBe(100010)
  })

  it("ignores non-numeric codes", () => {
    expect(nextSequence(["C-1011", "100005", "ABC"])).toBe(100006)
  })
})

describe("mock yearly next-sequence and serialNumber sorting", () => {
  it("scopes nextOfferSequence and GET /offers/next-sequence by issueDate year", async () => {
    db.session.userId = "acct-admin"
    expect(nextOfferSequence(2026)).toBeGreaterThan(1)
    expect(nextOfferSequence(2027)).toBe(1)

    const response = (await mockTransport("/offers/next-sequence", {
      method: "GET",
      query: { offerType: "Loc", issueDate: "2027-01-05" },
    })) as {
      suggestedSequence: number
      suggestedReference: string
      isFirstOffer: boolean
      isFirstDocument: boolean
    }

    expect(response).toEqual({
      suggestedSequence: 1,
      suggestedReference: "Loc/0001-2027/YL/AA",
      isFirstOffer: false,
      isFirstDocument: false,
    })

    const intResponse = (await mockTransport("/offers/next-sequence", {
      method: "GET",
      query: { offerType: "Int", issueDate: "2027-02-01" },
    })) as typeof response

    expect(intResponse.suggestedSequence).toBe(1)
    expect(intResponse.suggestedReference).toBe("Int/0001-2027/YL/AA")
  })

  it("sorts serialNumber by (year, sequence, version) including legacy references and >=100000 sequences", async () => {
    const base: Offer = structuredClone(originalOffers[0])
    db.offers.splice(
      0,
      db.offers.length,
      {
        ...base,
        id: "legacy-2026",
        reference: "3089/OCT./YL/AA",
        sequenceYear: undefined,
        issueDate: "2026-10-15",
        version: 1,
      },
      {
        ...base,
        id: "large-2026",
        reference: "Loc/120000-2026/YL/AA",
        sequenceYear: 2026,
        issueDate: "2026-12-20",
        version: 1,
      },
      {
        ...base,
        id: "first-2027",
        reference: "Loc/0001-2027/YL/AA",
        sequenceYear: 2027,
        issueDate: "2027-01-05",
        version: 1,
      },
      {
        ...base,
        id: "first-2027-v2",
        reference: "Loc/0001-2027/YL/AA",
        sequenceYear: 2027,
        issueDate: "2027-01-06",
        version: 2,
      },
      {
        ...base,
        id: "old-2025",
        reference: "Loc/0900-2025/YL/AA",
        sequenceYear: 2025,
        issueDate: "2025-12-01",
        version: 1,
      },
    )

    const desc = (await mockTransport("/offers", {
      method: "GET",
      query: { sortBy: "serialNumber", sortDir: "desc", pageSize: 20 },
    })) as OfferListPage

    expect(desc.items.map((item) => item.id)).toEqual([
      "first-2027-v2",
      "first-2027",
      "large-2026",
      "legacy-2026",
      "old-2025",
    ])
  })
})
