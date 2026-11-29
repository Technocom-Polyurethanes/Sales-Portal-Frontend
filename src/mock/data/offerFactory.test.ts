import { describe, expect, it } from "vitest"

import type { OfferUom } from "../../lib/calculations/uom"
import { buildOffer, packaging, type OfferSpec } from "./offerFactory"

const spec = (uom: OfferUom, ratePerKg: number, productId = "prod-1"): OfferSpec => ({
  sequence: 4001,
  customerIndex: 0,
  issueDate: "2026-11-29",
  status: "draft" as const,
  version: 1,
  lines: [
    {
      productId,
      uom,
      ratePerKg,
      packaging: [packaging("drum", "Drum", 210, 19)],
    },
  ],
})

describe("mock offer factory", () => {
  it("derives the billed quantity from the selected unit", () => {
    const cases: { uom: OfferUom; rate: number; quantity: number }[] = [
      { uom: "kg", rate: 100, quantity: 3990 },
      { uom: "ton", rate: 100000, quantity: 3.99 },
      { uom: "unit", rate: 21000, quantity: 19 },
    ]

    for (const item of cases) {
      const line = buildOffer(spec(item.uom, item.rate)).lines[0]

      expect(line.uom).toBe(item.uom)
      expect(line.quantity).toBe(item.quantity)
      expect(line.quantityKg).toBe(3990)
      expect(line.amount).toBe(399000)
    }
  })

  it("totals a mixed offer across the three units", () => {
    const offer = buildOffer({
      ...spec("kg", 100),
      lines: [
        spec("kg", 100).lines[0],
        { ...spec("ton", 100000).lines[0], productId: "prod-2" },
        { ...spec("unit", 21000).lines[0], productId: "prod-3" },
      ],
    })

    expect(offer.lines.map((line: any) => line.quantity)).toEqual([3990, 3.99, 19])
    expect(offer.totals.subtotal).toBe(1197000)
  })
})
