import { ApiError, type Query } from "../lib/api/types"

import { roleCan } from "../features/account/permissions"

import { auditLogs } from "./data/auditLogs"

import { db, sessionAccount } from "./db"

import type { Route } from "./transport"

const CATEGORIES = [
  "auth",

  "offers",

  "customers",

  "materials",

  "banks",

  "catalog",

  "settings",

  "users",

  "imports",
]

const ACTIONS = [
  "auth.login",

  "auth.login_failed",

  "auth.password_changed",

  "offer.created",

  "offer.updated",

  "offer.revised",

  "offer.status_changed",

  "offer.deleted",

  "offer.document_opened",

  "offer.submitted_for_review",

  "offer.review_withdrawn",

  "offer.review_approved",

  "offer.review_changes_requested",

  "offer.review_revoked",

  "offer.printed",

  "offer.admin_override",

  "customer.created",

  "customer.updated",

  "customer.deleted",

  "material.created",

  "material.updated",

  "material.deleted",

  "bank.created",

  "bank.updated",

  "bank.deleted",

  "catalog.payment_term_created",

  "catalog.payment_term_updated",

  "settings.updated",

  "user.created",

  "user.updated",

  "user.password_reset",

  "user.deleted",

  "import.committed",
]

type Bucket = { key: string; count: number }

function localDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Logs are bucketed in the viewer's local day, then keyed in UTC for the API. */
function utcHourKey(date: Date): string {
  const hour = Math.floor(
    ((date.getHours() * 60 + date.getTimezoneOffset()) / 60 + 24) % 24,
  )
  return String(hour).padStart(2, "0")
}

function countBy(
  logs: typeof auditLogs,
  keyOf: (log: (typeof auditLogs)[number]) => string,
): Bucket[] {
  const counts = new Map<string, number>()
  for (const log of logs) {
    const key = keyOf(log)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return [...counts].map(([key, count]) => ({ key, count }))
}

function requireAdmin() {
  if (!roleCan(sessionAccount().role, "audit.view")) {
    throw new ApiError("You do not have permission to do that.", 403)
  }
}

function matchingLogs(query: Query) {
  const search = String(query.search ?? "")

    .trim()

    .toLowerCase()

  const from = String(query.from ?? "")

  const to = String(query.to ?? "")

  const matches = auditLogs

    .filter((log) => {
      if (from && log.occurredAt < from) return false

      if (to && log.occurredAt > to) return false

      if (query.actorId && log.actorUserId !== String(query.actorId))
        return false

      if (query.category && log.category !== String(query.category))
        return false

      if (query.action && log.action !== String(query.action)) return false

      if (query.outcome && log.outcome !== String(query.outcome)) return false

      if (query.entityType && log.entityType !== String(query.entityType))
        return false

      if (query.entityId && log.entityId !== String(query.entityId))
        return false

      if (!search) return true

      return [log.description, log.entityLabel ?? "", log.actorUsername].some(
        (value) => value.toLowerCase().includes(search),
      )
    })

    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))

  return matches
}

function findLogs(query: Query) {
  const matches = matchingLogs(query)

  const pageSize = Math.max(1, Number(query.pageSize ?? 20))

  const totalPages = Math.max(1, Math.ceil(matches.length / pageSize))

  const page = Math.min(Math.max(1, Number(query.page ?? 1)), totalPages)

  return {
    items: matches.slice((page - 1) * pageSize, page * pageSize),

    page,

    pageSize,

    totalCount: matches.length,

    totalPages,
  }
}

export const auditRoutes: Route[] = [
  {
    method: "GET",

    segments: ["audit-logs", "filters"],

    handle: () => {
      requireAdmin()

      return {
        actors: db.accounts

          .map(({ id, username, fullName }) => ({ id, username, fullName }))

          .sort((a, b) => a.username.localeCompare(b.username)),

        categories: CATEGORIES,

        actions: ACTIONS,
      }
    },
  },

  {
    method: "GET",

    segments: ["audit-logs", "summary"],

    handle: ({ query }) => {
      requireAdmin()

      const logs = matchingLogs(query)

      const days = Array.from({ length: 30 }, (_, index) => {
        const date = new Date()
        date.setHours(0, 0, 0, 0)
        date.setDate(date.getDate() - (29 - index))
        return localDay(date)
      })
      const dayCounts = new Map(days.map((day) => [day, 0]))
      const hourCounts = new Map<string, number>()
      for (const log of logs) {
        const date = new Date(log.occurredAt)
        const day = localDay(date)
        if (dayCounts.has(day)) dayCounts.set(day, (dayCounts.get(day) ?? 0) + 1)
        const hour = utcHourKey(date)
        hourCounts.set(hour, (hourCounts.get(hour) ?? 0) + 1)
      }

      const failedSignIns = logs.filter(
        (log) => log.action === "auth.login_failed",
      )
      const lastFailed = failedSignIns[0]

      return {
        totalCount: logs.length,

        byAction: countBy(logs, (log) => log.action),

        byCategory: countBy(logs, (log) => log.category),

        byOutcome: countBy(logs, (log) => log.outcome),

        byActor: countBy(
          logs,
          (log) => log.actorUserId ?? log.actorUsername ?? "anonymous",
        ),

        byDay: [...dayCounts].map(([key, count]) => ({ key, count })),

        signIns: logs.filter(
          (log) => log.action === "auth.login" && log.outcome === "success",
        ).length,

        failedSignIns: failedSignIns.length,

        activeUsers: new Set(logs.map((log) => log.actorUserId).filter(Boolean))
          .size,

        lastFailedSignInAt: lastFailed?.occurredAt ?? null,

        lastFailedSignInUsername: lastFailed?.actorUsername ?? null,

        byHour: Array.from({ length: 24 }, (_, index) => {
          const key = String(index).padStart(2, "0")
          return { key, count: hourCounts.get(key) ?? 0 }
        }),
      }
    },
  },

  {
    method: "GET",

    segments: ["audit-logs", "export"],

    handle: ({ query }) => {
      requireAdmin()

      const header = "id,occurredAt,actor,action,category,outcome,description\n"

      return (
        header +
        matchingLogs(query)

          .map((log) =>
            [
              log.id,

              log.occurredAt,

              log.actorUsername,

              log.action,

              log.category,

              log.outcome,

              `"${log.description.replace(/"/g, '""')}"`,
            ].join(","),
          )

          .join("\n")
      )
    },
  },

  {
    method: "GET",

    segments: ["audit-logs"],

    handle: ({ query }) => {
      requireAdmin()

      return findLogs(query)
    },
  },
]
