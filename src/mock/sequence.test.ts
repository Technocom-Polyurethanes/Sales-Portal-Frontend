import { describe, expect, it } from "vitest"

import { nextSequence } from "./db"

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
