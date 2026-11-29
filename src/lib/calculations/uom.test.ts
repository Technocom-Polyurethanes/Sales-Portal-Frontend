import { describe, expect, it } from "vitest"

import { billedQuantity, isUom, normalizeUom } from "./uom"

describe("offer line unit of measure", () => {
  it("treats a missing or empty unit as kilograms", () => {
    expect(normalizeUom(undefined)).toBe("kg")
    expect(normalizeUom(null)).toBe("kg")
    expect(normalizeUom("")).toBe("kg")
    expect(isUom(undefined)).toBe(false)
  })

  it("bills kilograms by physical weight", () => {
    expect(billedQuantity("kg", 3990, 19)).toBe(3990)
  })

  it("bills tons to three decimals", () => {
    expect(billedQuantity("ton", 3990, 19)).toBe(3.99)
  })

  it("bills units by the package count", () => {
    expect(billedQuantity("unit", 3990, 19)).toBe(19)
  })

  it("rejects an unknown unit", () => {
    expect(() => normalizeUom("bag")).toThrow(/unit of measure/i)
    expect(() => billedQuantity("bag", 3990, 19)).toThrow(/unit of measure/i)
  })
})
