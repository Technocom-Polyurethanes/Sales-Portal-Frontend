import { describe, expect, it } from "vitest"

import {
  DEFAULT_VALIDITY_DAYS,
  expiryDateFrom,
  MAX_VALIDITY_DAYS,
  normalizeValidityDays,
} from "./validity"

describe("offer validity", () => {
  it("is valid for seven days by default", () => {
    expect(DEFAULT_VALIDITY_DAYS).toBe(7)
  })

  it("counts working days after the issue date", () => {
    // 2026-12-06 is a Sunday.
    expect(expiryDateFrom("2026-12-06", 4)).toBe("2026-12-10")
    expect(expiryDateFrom("2026-12-03", 7)).toBe("2026-12-14")
    expect(expiryDateFrom("2026-12-03", 30)).toBe("2027-01-14")
  })

  it("skips Friday and Saturday", () => {
    // 2026-12-10 is a Thursday: the next working day is Sunday.
    expect(expiryDateFrom("2026-12-10", 1)).toBe("2026-12-13")
    expect(expiryDateFrom("2026-12-11", 1)).toBe("2026-12-13")
    expect(expiryDateFrom("2026-12-12", 1)).toBe("2026-12-13")
  })

  it("crosses month and year boundaries", () => {
    expect(expiryDateFrom("2026-12-28", 7)).toBe("2027-01-06")
    expect(expiryDateFrom("2026-02-25", 7)).toBe("2026-03-08")
  })

  it("keeps the issue date when the validity is empty", () => {
    expect(expiryDateFrom("2026-12-03", 0)).toBe("2026-12-03")
  })

  it("returns the input untouched when the issue date is not a date", () => {
    expect(expiryDateFrom("", 7)).toBe("")
    expect(expiryDateFrom("soon", 7)).toBe("soon")
  })

  it("normalizes what is typed in the builder", () => {
    expect(normalizeValidityDays(7)).toBe(7)
    expect(normalizeValidityDays("14")).toBe(14)
    expect(normalizeValidityDays(7.9)).toBe(7)
    expect(normalizeValidityDays(-3)).toBe(0)
    expect(normalizeValidityDays("")).toBe(0)
    expect(normalizeValidityDays("abc")).toBe(0)
    expect(normalizeValidityDays(undefined)).toBe(0)
    expect(normalizeValidityDays(10_000)).toBe(MAX_VALIDITY_DAYS)
  })
})
