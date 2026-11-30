import { api } from "../../lib/api/client"
import type { Query } from "../../lib/api/types"
import { failedLoginUsername } from "../../lib/failedLogin"

import type { PaginatedResult } from "../../lib/api/lookup"

import type {
  AuditFilterOptions,
  AuditLog,
  AuditLogPage,
  AuditLogQuery,
  AuditSummary,
} from "./types"

export const AUDIT_PAGE_SIZE = 50

function dayBoundary(
  value: string | undefined,
  hour: number,
  minute: number,
  second: number,
  millisecond: number,
) {
  if (!value) return undefined
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(year, month - 1, day, hour, minute, second, millisecond)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

export function auditQuery(params: AuditLogQuery): Query {
  return {
    search: params.search?.trim() || undefined,
    from: dayBoundary(params.from, 0, 0, 0, 0),
    to: dayBoundary(params.to, 23, 59, 59, 999),
    actorId: params.actorId || undefined,
    category: params.category || undefined,
    action: params.action || undefined,
    outcome: params.outcome || undefined,
    entityType: params.entityType || undefined,
    page: params.page ?? 1,
    pageSize: params.pageSize ?? AUDIT_PAGE_SIZE,
  }
}

type SummaryBucket = {
  key: string
  count: number
}

function bucketValue(item: SummaryBucket | number): number {
  return typeof item === "number" ? item : (item.count ?? 0)
}

/** Backend hour keys are UTC; the chart is ordered by the viewer's local hour. */
export function normalizeHourBuckets(
  source: Array<SummaryBucket | number> | undefined,
  offsetMinutes = new Date().getTimezoneOffset(),
): number[] | undefined {
  if (!Array.isArray(source)) return undefined

  const counts = new Map<number, number>()
  source.forEach((item, index) => {
    if (typeof item === "number") {
      counts.set(index, item)
      return
    }
    const hour = Number(item.key)
    if (Number.isInteger(hour) && hour >= 0 && hour < 24) {
      counts.set(hour, item.count ?? 0)
    }
  })

  return Array.from({ length: 24 }, (_, localHour) => {
    const utcHour =
      ((Math.floor((localHour * 60 + offsetMinutes) / 60) % 24) + 24) % 24
    return counts.get(utcHour) ?? 0
  })
}

type AuditSummaryResponse = {
  totalCount?: number
  byAction?: SummaryBucket[]
  byCategory?: SummaryBucket[]
  byOutcome?: SummaryBucket[]
  byActor?: SummaryBucket[]
  byDay?: Array<SummaryBucket | number>
  actions?: number
  failures?: number
  signIns?: number
  failedSignIns?: number
  activeUsers?: number
  lastFailedSignInAt?: string | null
  lastFailedSignInUsername?: string | null
  byHour?: Array<SummaryBucket | number>
}

function countWhere(buckets: SummaryBucket[] | undefined, key: string) {
  return buckets?.find((item) => String(item.key).toLowerCase() === key)?.count
}

/** The backend returns buckets; the screen needs counts and a plain timeline. */
function normalizeSummary(raw: AuditSummaryResponse): AuditSummary {
  const byDay = Array.isArray(raw.byDay)
    ? raw.byDay.map(bucketValue)
    : undefined
  const byDayKeys = Array.isArray(raw.byDay)
    ? raw.byDay
        .map((item) => (typeof item === "number" ? "" : item.key))
        .filter(Boolean)
    : undefined

  return {
    actions: raw.actions ?? raw.totalCount,
    failures: raw.failures ?? countWhere(raw.byOutcome, "failure"),
    signIns: raw.signIns,
    failedSignIns: raw.failedSignIns,
    activeUsers: raw.activeUsers,
    lastFailedSignInAt: raw.lastFailedSignInAt,
    lastFailedSignInUsername: raw.lastFailedSignInUsername,
    byHour: normalizeHourBuckets(raw.byHour),
    byDay,
    byDayKeys,
  }
}

/** A login with no actor id cannot be a successful sign-in; older rows mislabel it. */
function normalizeRow(row: AuditLog): AuditLog {
  if (row.action !== "auth.login" || row.actorUserId) {
    return row
  }
  return {
    ...row,
    action: "auth.login_failed",
    outcome: "failure",
    statusCode: 401,
    description:
      row.description === "Signed in" ? "Failed sign-in attempt" : row.description,
  }
}

export const auditApi = {
  list(params: AuditLogQuery = {}): Promise<PaginatedResult<AuditLog>> {
    return api
      .get<AuditLogPage>("/audit-logs", auditQuery(params))
      .then((result) => ({
        ...result,
        items: result.items.map((row) => {
          const normalized = normalizeRow(row)
          const username = failedLoginUsername(normalized)
          return username ? { ...normalized, actorUsername: username } : normalized
        }),
        totalPages: Math.max(1, Math.ceil(result.totalCount / result.pageSize)),
      }))
  },

  filters(): Promise<AuditFilterOptions> {
    return api.get<AuditFilterOptions>("/audit-logs/filters")
  },

  summary(params: AuditLogQuery = {}): Promise<AuditSummary> {
    return api
      .get<AuditSummaryResponse>("/audit-logs/summary", auditQuery(params))
      .then(normalizeSummary)
  },

  /** A blob download through the shared transport, so mock and HTTP agree. */
  async exportCsv(params: AuditLogQuery = {}): Promise<{
    blob: Blob
    filename: string
  }> {
    const result = await api.request<unknown>("/audit-logs/export", {
      method: "GET",
      query: auditQuery(params),
      responseType: "blob",
    })
    if (typeof result === "string") {
      return {
        blob: new Blob([result], { type: "text/csv" }),
        filename: "audit-log.csv",
      }
    }
    const payload = result as {
      blob: Blob
      filename?: string
    }
    return { blob: payload.blob, filename: payload.filename ?? "audit-log.csv" }
  },
}
