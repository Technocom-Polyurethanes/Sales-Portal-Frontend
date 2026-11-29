import { describe, expect, it } from "vitest"

import { auditEntityRoute } from "./entityRoute"

describe("audit record links", () => {
  it("maps backend detail routes to the workspace list pages", () => {
    expect(auditEntityRoute("/materials/mat-1")).toBe("/products")
    expect(auditEntityRoute("/banks/bank-1")).toBe("/banks")
    expect(auditEntityRoute("/users/acct-1")).toBe("/users")
    expect(auditEntityRoute("/offers/offer-42")).toBe("/offers/offer-42")
    expect(auditEntityRoute(null)).toBeUndefined()
  })
})
