import { describe, expect, it } from "vitest"

import {
  auditQueryParams,
  isLongRange,
  parseAuditState,
  presetRange,
  type AuditQueryState,
} from "./auditQueryState"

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

  it("stores concrete dates only for a custom range", () => {
    const params = auditQueryParams({
      ...state("2026-11-01", "2026-11-07"),
      preset: "seven",
    })

    expect(params.get("preset")).toBe("seven")
    expect(params.has("from")).toBe(false)
    expect(params.has("to")).toBe(false)
  })

  it("ignores stale dates on a relative preset when restoring the URL", () => {
    const today = new Date(2026, 10, 29, 12)
    const restored = parseAuditState(
      new URLSearchParams("preset=seven&from=2020-01-01&to=2020-01-07"),
      today,
    )

    expect([restored.from, restored.to]).toEqual(presetRange("seven", today))
  })
})
