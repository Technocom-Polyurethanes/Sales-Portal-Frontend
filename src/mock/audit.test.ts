import "@/mock"
import { beforeEach, describe, expect, it } from "vitest"

import { auditApi } from "../features/audit/api"

import { db } from "./db"

describe("mock audit summary", () => {
  beforeEach(() => {
    db.session.userId = "acct-admin"
  })

  it("returns the full backend bucket contract", async () => {
    const summary = await auditApi.summary()

    expect(summary.actions).toBeGreaterThan(0)
    expect(summary.signIns).toBe(2)
    expect(summary.failedSignIns).toBe(1)
    expect(summary.activeUsers).toBeGreaterThan(0)
    expect(summary.lastFailedSignInAt).not.toBeNull()
    expect(summary.lastFailedSignInUsername).toBe("unknown@technocom.example")
    expect(summary.byDay).toHaveLength(30)
    const today = new Date()
    const pad = (value: number) => String(value).padStart(2, "0")
    const expectedDay = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
    expect(summary.byDayKeys?.[29]).toBe(expectedDay)
    expect(summary.byHour).toHaveLength(24)
  })
})
