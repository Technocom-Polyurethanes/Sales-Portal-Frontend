import { describe, expect, it } from "vitest"

import { ApiError } from "../../lib/api/types"

import { isUnconfirmedSave } from "./saveError"

describe("isUnconfirmedSave", () => {
  it("treats a dropped connection as unconfirmed", () => {
    expect(isUnconfirmedSave(new TypeError("Failed to fetch"))).toBe(true)
    expect(isUnconfirmedSave(new ApiError("Network error", 0))).toBe(true)
  })

  it("treats a server or proxy failure as unconfirmed", () => {
    expect(isUnconfirmedSave(new ApiError("Bad gateway", 502))).toBe(true)
    expect(isUnconfirmedSave(new ApiError("Unavailable", 503))).toBe(true)
    expect(isUnconfirmedSave(new ApiError("Timeout", 504))).toBe(true)
    expect(isUnconfirmedSave(new ApiError("Boom", 500))).toBe(true)
  })

  it("treats a refusal as a definite failure", () => {
    expect(isUnconfirmedSave(new ApiError("Invalid", 400))).toBe(false)
    expect(isUnconfirmedSave(new ApiError("Forbidden", 403))).toBe(false)
    expect(isUnconfirmedSave(new ApiError("Conflict", 409))).toBe(false)
    expect(isUnconfirmedSave(new ApiError("Too many", 429))).toBe(false)
  })

  it("does not claim a programming error is a dropped connection", () => {
    expect(isUnconfirmedSave(new Error("undefined is not a function"))).toBe(false)
    expect(isUnconfirmedSave("nope")).toBe(false)
  })
})
