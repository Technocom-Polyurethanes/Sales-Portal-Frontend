import { useCallback, useEffect, useRef, useState } from "react"

import Badge, { type BadgeProps } from "../../../components/ui/Badge"
import Button from "../../../components/ui/Button"
import Card from "../../../components/ui/Card"
import Icon from "../../../components/ui/Icon"
import { useToast } from "../../../components/ui/ToastProvider"
import { useTranslation } from "../../../i18n/I18nProvider"
import type { TranslationKey } from "../../../i18n/types"
import { localeForLanguage, type Locale } from "../../../lib/formatters/locale"
import { formatNumber, formatRelative } from "../../../lib/formatters/relative"
import { systemApi } from "../api"
import type { AdminJobDto } from "../types"

const STATUS_KEYS: Record<string, TranslationKey> = {
  Queued: "jobs.status.queued",
  Running: "jobs.status.running",
  Retrying: "jobs.status.retrying",
  Succeeded: "jobs.status.succeeded",
  Failed: "jobs.status.failed",
  Cancelled: "jobs.status.cancelled",
  Interrupted: "jobs.status.interrupted",
}

const TONES: Record<string, BadgeProps["variant"]> = {
  Queued: "neutral",
  Running: "issued",
  Retrying: "draft",
  Succeeded: "accepted",
  Failed: "rejected",
  Cancelled: "neutral",
  Interrupted: "neutral",
}

export default function AdminJobsList() {
  const { t, language } = useTranslation()
  const { notify } = useToast()
  const locale = localeForLanguage(language)
  const [jobs, setJobs] = useState<AdminJobDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<string>("")
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(true)
  const PAGE_SIZE = 50
  const busy = useRef<Set<string>>(new Set())

  const loadJobs = useCallback(async (pageNum: number, append = false) => {
    try {
      setLoading(true)
      setError(null)
      const data = await systemApi.listAllJobs(statusFilter || undefined, pageNum * PAGE_SIZE)
      if (append) {
        setJobs((current) => [...current, ...data])
      } else {
        setJobs(data)
      }
      setHasMore(data.length === PAGE_SIZE)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    loadJobs(1, false)
    setPage(1)
  }, [statusFilter, loadJobs])

  const handleRetry = async (job: AdminJobDto) => {
    if (busy.current.has(job.id)) return
    busy.current.add(job.id)
    try {
      await systemApi.retryJob(job.id)
      notify(t("jobs.retryStarted"), "success")
      loadJobs(1, false)
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : t("jobs.actionFailed"), "error")
    } finally {
      busy.current.delete(job.id)
    }
  }

  const statusOptions = [
    { value: "", label: t("system.jobs.allStatuses") },
    { value: "Queued", label: t("jobs.status.queued") },
    { value: "Running", label: t("jobs.status.running") },
    { value: "Retrying", label: t("jobs.status.retrying") },
    { value: "Succeeded", label: t("jobs.status.succeeded") },
    { value: "Failed", label: t("jobs.status.failed") },
    { value: "Cancelled", label: t("jobs.status.cancelled") },
    { value: "Interrupted", label: t("jobs.status.interrupted") },
  ]

  return (
    <Card className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-2 border-b border-line-soft px-4 py-3">
        <strong className="text-sm font-semibold text-ink">{t("system.jobs.title")}</strong>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="flex h-8 w-auto items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-sm text-ink focus-visible:outline-2 focus-visible:outline-primary"
        >
          {statusOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-auto">
        {loading && jobs.length === 0 && (
          <p role="status" className="px-4 py-6 text-sm text-muted">
            {t("system.jobs.loading")}
          </p>
        )}

        {error && jobs.length === 0 && (
          <div className="flex items-center justify-between gap-2 px-4 py-6">
            <p role="alert" className="text-sm text-muted">
              {t("system.jobs.loadFailed")}
            </p>
            <Button size="sm" variant="secondary" onClick={() => loadJobs(1, false)}>
              {t("common.retry")}
            </Button>
          </div>
        )}

        {!loading && !error && jobs.length === 0 && (
          <p className="px-4 py-6 text-sm text-muted">{t("system.jobs.empty")}</p>
        )}

        {jobs.length > 0 && (
          <div className="border-t border-line-soft">
            <table className="w-full min-w-136 text-start text-xs" role="table">
              <thead className="text-muted sticky top-0 bg-surface z-10">
                <tr>
                  <th scope="col" className="px-2 pb-2 font-semibold">{t("system.jobs.columns.type")}</th>
                  <th scope="col" className="px-2 pb-2 font-semibold">{t("system.jobs.columns.user")}</th>
                  <th scope="col" className="px-2 pb-2 font-semibold">{t("system.jobs.columns.status")}</th>
                  <th scope="col" className="px-2 pb-2 font-semibold">{t("system.jobs.columns.attempt")}</th>
                  <th scope="col" className="px-2 pb-2 font-semibold">{t("system.jobs.columns.started")}</th>
                  <th scope="col" className="px-2 pb-2 font-semibold">{t("system.jobs.columns.finished")}</th>
                  <th scope="col" className="px-2 pb-2 font-semibold">{t("system.jobs.columns.nextAttempt")}</th>
                  <th scope="col" className="px-2 pb-2 font-semibold">{t("system.jobs.columns.error")}</th>
                  <th scope="col" className="px-2 pb-2 font-semibold">{t("system.jobs.columns.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {jobs.map((job) => (
                  <tr key={job.id} className="align-top text-ink">
                    <td className="px-2 py-2 font-medium">{job.type}</td>
                    <td className="px-2 py-2 text-muted">{job.userName || job.userId}</td>
                    <td className="px-2 py-2">
                      <Badge variant={TONES[job.status] || "neutral"}>
                        {t(STATUS_KEYS[job.status] || job.status)}
                      </Badge>
                    </td>
                    <td className="px-2 py-2 text-muted">
                      {t("jobs.attempt", { attempt: job.attempt, max: job.maxAttempts })}
                    </td>
                    <td className="px-2 py-2 text-muted">
                      {job.startedAt ? formatRelative(job.startedAt, Date.now(), locale) : "—"}
                    </td>
                    <td className="px-2 py-2 text-muted">
                      {job.finishedAt ? formatRelative(job.finishedAt, Date.now(), locale) : "—"}
                    </td>
                    <td className="px-2 py-2 text-muted">
                      {job.nextAttemptAt && job.status === "Retrying"
                        ? formatRelative(job.nextAttemptAt, Date.now(), locale)
                        : "—"}
                    </td>
                    <td className="px-2 py-2 text-muted max-w-[200px] truncate">
                      {job.errorCode && (
                        <>
                          <code className="text-xs bg-line-soft px-1 rounded">{job.errorCode}</code>
                          {job.errorMessage && <span className="ml-1">{job.errorMessage}</span>}
                        </>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      {job.canRetry && (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busy.current.has(job.id)}
                          onClick={() => void handleRetry(job)}
                        >
                          {t("jobs.retry")}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {hasMore && !loading && jobs.length > 0 && (
          <div className="border-t border-line-soft px-4 py-3">
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => loadJobs(page + 1, true)}
              disabled={loading}
            >
              {t("system.jobs.loadMore")}
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}
