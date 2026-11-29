import { describe, expect, it } from "vitest"

import { isLongRange, type AuditQueryState } from "./auditQueryState"

const state = (from: string, to: string): AuditQueryState => ({
  search: "",
  from,
  to,
  actorId: "",
  category: "",
  action: "",
  outcome: "",
  preset: "custom",
  entityType: "",
  entityId: "",
  page: 1,
  pageSize: 50,
})

describe("audit range helpers", () => {
  it("measures calendar days without DST drift", () => {
    expect(isLongRange(state("2026-10-29", "2026-11-01"))).toBe(false)
    expect(isLongRange(state("2026-10-29", "2026-11-02"))).toBe(true)
    expect(isLongRange(state("", "2026-03-11"))).toBe(false)
  })
})
