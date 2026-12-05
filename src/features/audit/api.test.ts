// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"

import { registerTransport } from "../../lib/api/transport"
import { rememberFailedLogin } from "../../lib/failedLogin"

import { auditApi } from "./api"
import type { AuditLog } from "./types"

const emptyPage = { items: [], page: 1, pageSize: 50, totalCount: 0 }

describe("auditApi", () => {
  it("maps local calendar days to inclusive UTC boundaries", async () => {
    const transport = vi.fn(async () => emptyPage)

    registerTransport(transport)

    await auditApi.list({
      from: "2026-11-20",

      to: "2026-11-27",

      search: " offer ",
    })

    const from = new Date(2026, 10, 20, 0, 0, 0, 0).toISOString()
    const to = new Date(2026, 10, 27, 23, 59, 59, 999).toISOString()

    expect(transport).toHaveBeenCalledWith("/audit-logs", {
      method: "GET",

      query: {
        search: "offer",

        from,

        to,

        actorId: undefined,

        category: undefined,

        action: undefined,

        outcome: undefined,

        entityType: undefined,

        page: 1,

        pageSize: 50,
      },
    })
  })

  it("treats an anonymous sign-in row as a failed sign-in", async () => {
    const row = {
      id: "log-1",
      occurredAt: "2026-11-30T10:00:00.000Z",
      actorUserId: null,
      actorUsername: "ada",
      actorFullName: "Anonymous",
      action: "auth.login",
      category: "auth",
      description: "Signed in",
      outcome: "success",
      path: "/api/auth/login",
      statusCode: 200,
      details: {},
    } as AuditLog

    registerTransport(
      vi.fn(async () => ({
        items: [row],
        page: 1,
        pageSize: 50,
        totalCount: 1,
      })),
    )

    const result = await auditApi.list()

    expect(result.items[0]).toMatchObject({
      action: "auth.login_failed",
      outcome: "failure",
      statusCode: 401,
      description: "Failed sign-in attempt",
    })
  })

  it("uses the attempted username from the sign-in screen for a recent failed row", async () => {
    rememberFailedLogin("admin")
    const row = {
      id: "log-2",
      occurredAt: new Date().toISOString(),
      actorUserId: null,
      actorUsername: "",
      actorFullName: "",
      action: "auth.login_failed",
      category: "auth",
      description: "Failed sign-in attempt",
      outcome: "failure",
      path: "/api/auth/login",
      statusCode: 401,
      details: {},
    } as AuditLog

    registerTransport(
      vi.fn(async () => ({
        items: [row],
        page: 1,
        pageSize: 50,
        totalCount: 1,
      })),
    )

    try {
      const result = await auditApi.list()
      expect(result.items[0].actorUsername).toBe("admin")
    } finally {
      sessionStorage.clear()
    }
  })

  it("asks the server for the filter options", async () => {
    const transport = vi.fn(async () => ({
      actors: [],

      categories: [],

      actions: [],
    }))

    registerTransport(transport)

    await auditApi.filters()

    expect(transport).toHaveBeenCalledWith("/audit-logs/filters", {
      method: "GET",
    })
  })

  it("maps backend summary buckets into the tiles and chart", async () => {
    const transport = vi.fn(async () => ({
      totalCount: 9,
      byOutcome: [
        { key: "success", count: 7 },
        { key: "failure", count: 2 },
      ],
      byCategory: [{ key: "auth", count: 3 }],
      byActor: [{ key: "admin", count: 4 }],
      byDay: [
        { key: "2026-11-27", count: 3 },
        { key: "2026-11-28", count: 6 },
      ],
    }))
    registerTransport(transport)

    const summary = await auditApi.summary()

    expect(summary.actions).toBe(9)
    expect(summary.failures).toBe(2)
    expect(summary.signIns).toBeUndefined()
    expect(summary.activeUsers).toBeUndefined()
    expect(summary.byDay).toEqual([3, 6])
    expect(summary.byDayKeys).toEqual(["2026-11-27", "2026-11-28"])
  })

  it("keeps every field of the full summary contract", async () => {
    registerTransport(
      vi.fn(async () => ({
        totalCount: 9,
        byAction: [{ key: "auth.login", count: 4 }],
        byCategory: [{ key: "auth", count: 4 }],
        byOutcome: [{ key: "failure", count: 1 }],
        byActor: [{ key: "acct-admin", count: 6 }],
        byDay: [{ key: "2026-11-28", count: 9 }],
        signIns: 4,
        activeUsers: 3,
        failedSignIns: 1,
        lastFailedSignInAt: "2026-11-28T09:00:00.000Z",
        lastFailedSignInUsername: "unknown@example.com",
        byHour: [{ key: "09", count: 2 }],
      })),
    )

    const summary = await auditApi.summary()

    expect(summary).toMatchObject({
      actions: 9,
      signIns: 4,
      activeUsers: 3,
      failedSignIns: 1,
      lastFailedSignInAt: "2026-11-28T09:00:00.000Z",
      lastFailedSignInUsername: "unknown@example.com",
    })
  })

  it("shifts UTC hour buckets into viewer-local hours and fills empty hours", async () => {
    const offsetMinutes = new Date().getTimezoneOffset()
    const utcHourAt = (localHour: number) =>
      (((Math.floor((localHour * 60 + offsetMinutes) / 60) % 24) + 24) % 24)
        .toString()
        .padStart(2, "0")
    registerTransport(
      vi.fn(async () => ({
        totalCount: 1,
        byHour: [{ key: utcHourAt(0), count: 7 }],
      })),
    )

    const summary = await auditApi.summary()

    expect(summary.byHour).toHaveLength(24)
    expect(summary.byHour?.[0]).toBe(7)
    expect(summary.byHour?.slice(1)).toEqual(Array(23).fill(0))
  })

  it("keeps the mock summary shape as it is", async () => {
    registerTransport(
      vi.fn(async () => ({
        actions: 4,
        failures: 1,
        byHour: Array(24).fill(0),
        byDay: Array(30).fill(0),
      })),
    )

    const summary = await auditApi.summary()

    expect(summary.actions).toBe(4)
    expect(summary.failures).toBe(1)
    expect(summary.byDay).toHaveLength(30)
    expect(summary.byDayKeys).toEqual([])
  })

  it("asks the transport for a blob instead of fetching directly", async () => {
    const blob = new Blob(["id,occurredAt\n"], { type: "text/csv" })
    const transport = vi.fn(async () => ({
      blob,
      filename: "audit.csv",
    }))
    registerTransport(transport)

    const result = await auditApi.exportCsv({ action: "customer.created" })

    expect(transport).toHaveBeenCalledWith("/audit-logs/export", {
      method: "GET",
      query: {
        search: undefined,
        from: undefined,
        to: undefined,
        actorId: undefined,
        category: undefined,
        action: "customer.created",
        outcome: undefined,
        entityType: undefined,
        page: 1,
        pageSize: 50,
      },
      responseType: "blob",
    })
    expect(result).toEqual({ blob, filename: "audit.csv" })
  })

  describe("a queued export", () => {
    const accepted = () => ({
      blob: new Blob([JSON.stringify({ jobId: "job-9", status: "Queued" })], {
        type: "application/json",
      }),
      filename: "download",
    })
    const csv = { blob: new Blob(["id\n"], { type: "text/csv" }), filename: "audit-log.csv" }
    const job = (status: string) => ({ id: "job-9", status })

    afterEach(() => {
      vi.useRealTimers()
    })

    it("waits for the job, then downloads the file", async () => {
      vi.useFakeTimers()
      let polls = 0
      const transport = vi.fn(async (path: string) => {
        if (path === "/audit-logs/export") return accepted()
        if (path === "/jobs/job-9") return job(++polls < 2 ? "Running" : "Succeeded")
        if (path === "/audit-logs/export/job-9/download") return csv
        throw new Error(`unexpected ${path}`)
      })
      registerTransport(transport as never)
      const onQueued = vi.fn()

      const pending = auditApi.exportCsv({}, { onQueued })
      await vi.advanceTimersByTimeAsync(5_000)

      expect(await pending).toEqual(csv)
      expect(onQueued).toHaveBeenCalledTimes(1)
      expect(transport.mock.calls.map(([path]) => path)).toEqual([
        "/audit-logs/export",
        "/jobs/job-9",
        "/jobs/job-9",
        "/audit-logs/export/job-9/download",
      ])
    })

    it("fails when the job fails, without trying to download", async () => {
      vi.useFakeTimers()
      const transport = vi.fn(async (path: string) =>
        path === "/audit-logs/export" ? accepted() : job("Failed"),
      )
      registerTransport(transport as never)

      const pending = auditApi.exportCsv()
      const outcome = expect(pending).rejects.toThrow("did not finish")
      await vi.advanceTimersByTimeAsync(3_000)
      await outcome

      expect(transport.mock.calls.map(([path]) => path)).not.toContain(
        "/audit-logs/export/job-9/download",
      )
    })

    it("keeps waiting when a status check cannot reach the server", async () => {
      vi.useFakeTimers()
      let polls = 0
      const transport = vi.fn(async (path: string) => {
        if (path === "/audit-logs/export") return accepted()
        if (path === "/jobs/job-9") {
          if (++polls === 1) throw new TypeError("Failed to fetch")
          return job("Succeeded")
        }
        return csv
      })
      registerTransport(transport as never)

      const pending = auditApi.exportCsv()
      await vi.advanceTimersByTimeAsync(5_000)

      expect(await pending).toEqual(csv)
      expect(polls).toBe(2)
    })

    it("gives up after the time limit instead of waiting forever", async () => {
      vi.useFakeTimers()
      const transport = vi.fn(async (path: string) =>
        path === "/audit-logs/export" ? accepted() : job("Running"),
      )
      registerTransport(transport as never)

      const pending = auditApi.exportCsv()
      const outcome = expect(pending).rejects.toThrow("too long")
      await vi.advanceTimersByTimeAsync(6 * 60_000)
      await outcome
    })
  })
})
