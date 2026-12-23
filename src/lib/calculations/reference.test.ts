import { describe, expect, it } from "vitest"

import {
  buildDocumentReference,
  buildOfferReference,
  nextReferenceSequence,
  parseDocumentReference,
  parseReference,
  referenceSequence,
  referenceYear,
  resolveInitials,
} from "./reference"

describe("document reference numbers", () => {
  it("builds offer references from the fixed sequence year", () => {
    expect(buildDocumentReference("Loc", 378, 2026, "JD")).toBe("Loc/0378-2026/YL/JD")
    expect(buildOfferReference("Int", 43, "jd", 2027)).toBe("Int/0043-2027/YL/JD")
  })

  it("keeps the reference stable across issue date changes (year comes from sequence year)", () => {
    const ref = buildDocumentReference("Loc", 1, 2026, "AA")
    expect(ref).toBe("Loc/0001-2026/YL/AA")
    // A later issue date must not change the built reference when the year is fixed.
    expect(buildDocumentReference("Loc", 1, 2026, "AA")).toBe(ref)
  })

  it("builds PO references for all four prefixes", () => {
    expect(buildDocumentReference("PO-Loc", 1, 2026, "AA")).toBe("PO-Loc/0001-2026/YL/AA")
    expect(buildDocumentReference("PO-Int", 406, 2026, "YL")).toBe("PO-Int/0406-2026/YL/YL")
  })

  it("previews January 2027 as 0001 for a fresh year", () => {
    expect(buildDocumentReference("Loc", 1, 2027, "JD")).toBe("Loc/0001-2027/YL/JD")
    expect(buildDocumentReference("PO-Loc", 1, 2027, "JD")).toBe("PO-Loc/0001-2027/YL/JD")
  })

  it("keeps every letter of the initials", () => {
    expect(buildDocumentReference("Loc", 1, 2026, "ABC")).toBe("Loc/0001-2026/YL/ABC")
  })

  it("parses offer and PO references back into parts", () => {
    expect(parseDocumentReference("Int/0043-2027/YL/jd")).toEqual({
      type: "Int",
      sequence: 43,
      year: 2027,
      initials: "JD",
    })
    expect(parseDocumentReference("PO-Loc/0001-2026/YL/AA")).toEqual({
      type: "PO-Loc",
      sequence: 1,
      year: 2026,
      initials: "AA",
    })
    expect(parseDocumentReference("PO-Int/0406-2026/YL/YL")).toEqual({
      type: "PO-Int",
      sequence: 406,
      year: 2026,
      initials: "YL",
    })
    expect(parseDocumentReference("Loc/42/YL/JD")).toEqual({
      type: "Loc",
      sequence: 42,
      year: 0,
      initials: "JD",
    })
    expect(parseReference("PO-Loc/0001-2026/YL/AA")).toBeNull()
    expect(parseReference("3089/OCT./YL/AA")).toBeNull()
  })

  it("reads the sequence and year of new and legacy references", () => {
    expect(referenceSequence("Loc/0377-2026/YL/AA")).toBe(377)
    expect(referenceSequence("PO-Loc/0001-2026/YL/AA")).toBe(1)
    expect(referenceSequence("Loc/42/YL/JD")).toBe(42)
    expect(referenceSequence("0000/2026")).toBe(0)
    expect(referenceSequence("3089/OCT./YL/AA")).toBe(3089)
    expect(referenceSequence("nonsense")).toBeNull()
    expect(referenceYear("Loc/0377-2026/YL/AA")).toBe(2026)
    expect(referenceYear("0000/2026")).toBe(2026)
    expect(referenceYear("3089/OCT./YL/AA")).toBe(0)
  })

  it("a revision keeps the original reference (same serial and year)", () => {
    const v1 = buildDocumentReference("Loc", 12, 2026, "AA")
    const parsed = parseDocumentReference(v1)!
    // A later-year revision reuses the sequence and year of version 1, never its own date or version.
    expect(buildDocumentReference("Loc", parsed.sequence, parsed.year, parsed.initials)).toBe(v1)
    expect(v1).toContain("-2026")
    expect(v1).not.toContain("2027")
  })

  it("a PO version 2 shows exactly the reference of version 1", () => {
    const v1 = parseDocumentReference("PO-Loc/0406-2026/YL/AA")!
    const v2 = buildDocumentReference(v1.type, v1.sequence, v1.year, v1.initials)
    expect(v2).toBe("PO-Loc/0406-2026/YL/AA")
    expect(v2).toBe(buildDocumentReference("PO-Loc", 406, 2026, "AA"))
  })

  it("resolves initials from the user", () => {
    expect(resolveInitials("j.d", "John Doe")).toBe("JD")
    expect(resolveInitials("", "John Doe")).toBe("JD")
    expect(resolveInitials(undefined, undefined)).toBe("NA")
  })

  it("increments the sequence for the next offer", () => {
    expect(nextReferenceSequence(3089)).toBe(3090)
  })
})
