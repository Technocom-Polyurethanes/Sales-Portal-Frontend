import { useEffect, useMemo, useRef, useState } from "react"

import Badge, { type BadgeVariant } from "../../components/ui/Badge"
import Button from "../../components/ui/Button"
import Icon from "../../components/ui/Icon"
import { useToast } from "../../components/ui/ToastProvider"
import { useTranslation } from "../../i18n/I18nProvider"
import type { TranslationKey } from "../../i18n/types"
import { useFocusTrap } from "../../lib/hooks/useFocusTrap"

import { jobsApi } from "./api"
import { isActiveJob, type Job, type JobStatus } from "./types"
import { useJobs } from "./useJobs"

const STATUS_KEYS: Record<JobStatus, TranslationKey> = {
  Queued: "jobs.status.queued",
  Running: "jobs.status.running",
  Retrying: "jobs.status.retrying",
  Succeeded: "jobs.status.succeeded",
  Failed: "jobs.status.failed",
  Cancelled: "jobs.status.cancelled",
  Interrupted: "jobs.status.interrupted",
}

const TONES: Record<JobStatus, BadgeVariant> = {
  Queued: "neutral",
  Running: "issued",
  Retrying: "draft",
  Succeeded: "accepted",
  Failed: "rejected",
  Cancelled: "neutral",
  Interrupted: "neutral",
}

function jobLabel(type: string, t: (key: TranslationKey) => string): string {
  return type === "import.commit" ? t("jobs.types.importCommit") : type
}

/** The caller's own background jobs, with cancel and retry. */
export default function JobsIndicator() {
  const { t } = useTranslation()
  const { notify } = useToast()
  const { data, loading, error, refresh, activeCount } = useJobs(10)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const wrapper = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  useFocusTrap(open, panel)

  const jobs = useMemo(() => data ?? [], [data])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [open])

  async function act(job: Job, action: "cancel" | "retry") {
    if (busy) return
    setBusy(job.id)
    try {
      if (action === "cancel") await jobsApi.cancel(job.id)
      else await jobsApi.retry(job.id)
      notify(
        action === "cancel" ? t("jobs.cancelRequested") : t("jobs.retryStarted"),
        "success",
      )
      refresh()
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : t("jobs.actionFailed"), "error")
    } finally {
      setBusy(null)
    }
  }

  const label =
    activeCount > 0 ? t("jobs.active", { count: activeCount }) : t("jobs.title")

  return (
    <div ref={wrapper} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="jobs-panel"
        onClick={() => setOpen((current) => !current)}
        className="relative flex h-9 w-9 items-center justify-center rounded-md border border-line text-muted transition-colors hover:bg-page hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <Icon name="clock" size={18} />
        {activeCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -inset-e-2 -top-2 min-w-5 rounded-full bg-primary px-1 text-center text-xs font-semibold leading-5 text-on-primary"
          >
            {activeCount > 99 ? "99+" : activeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          id="jobs-panel"
          ref={panel}
          role="dialog"
          aria-label={t("jobs.title")}
          tabIndex={-1}
          className="fixed inset-x-4 top-16 z-40 max-h-[min(32rem,calc(100vh-5rem))] overflow-hidden rounded-lg border border-line bg-surface shadow-xl focus:outline-none motion-safe:animate-panel-in sm:absolute sm:start-auto sm:inset-e-0 sm:top-11 sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <strong className="text-sm font-semibold text-ink">
              {t("jobs.title")}
            </strong>
            <button
              type="button"
              aria-label={t("common.close")}
              onClick={() => setOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-page hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
            >
              <Icon name="close" size={16} />
            </button>
          </div>

          <div className="max-h-[min(27rem,calc(100vh-9rem))] overflow-y-auto">
            {loading && jobs.length === 0 && (
              <p role="status" className="px-4 py-6 text-sm text-muted">
                {t("jobs.loading")}
              </p>
            )}
            {error && jobs.length === 0 && (
              <div className="flex items-center justify-between gap-2 px-4 py-6">
                <p role="alert" className="text-sm text-muted">
                  {t("jobs.loadFailed")}
                </p>
                <Button size="sm" variant="secondary" onClick={refresh}>
                  {t("common.retry")}
                </Button>
              </div>
            )}
            {!loading && !error && jobs.length === 0 && (
              <p className="px-4 py-6 text-sm text-muted">{t("jobs.empty")}</p>
            )}

            {jobs.length > 0 && (
              <ul className="divide-y divide-line-soft">
                {jobs.map((job) => {
                  const active = isActiveJob(job)
                  return (
                    <li key={job.id} className="flex flex-col gap-2 px-4 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 text-sm font-medium text-ink">
                          {jobLabel(job.type, t)}
                        </span>
                        <Badge variant={TONES[job.status]}>
                          {t(STATUS_KEYS[job.status])}
                        </Badge>
                      </div>

                      {active && (
                        <div className="flex items-center gap-2 text-xs text-muted">
                          <div
                            role="progressbar"
                            aria-label={jobLabel(job.type, t)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={job.progressPercent}
                            className="h-1.5 flex-1 overflow-hidden rounded-full bg-line-soft"
                          >
                            <div
                              className="h-full rounded-full bg-primary transition-[width] duration-200 motion-reduce:transition-none"
                              style={{ width: `${job.progressPercent}%` }}
                            />
                          </div>
                          <span>{job.progressPercent}%</span>
                        </div>
                      )}

                      {job.progressMessage && active && (
                        <p className="text-xs text-muted">{job.progressMessage}</p>
                      )}

                      {job.errorMessage && !active && (
                        <p className="text-xs text-danger">{job.errorMessage}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="me-auto text-xs text-muted">
                          {t("jobs.attempt", {
                            attempt: job.attempt,
                            max: job.maxAttempts,
                          })}
                        </span>
                        {job.canCancel && (
                          <Button
                            size="sm"
                            variant="subtle-danger"
                            loading={busy === job.id}
                            disabled={job.cancelRequested}
                            onClick={() => void act(job, "cancel")}
                          >
                            {job.cancelRequested
                              ? t("jobs.cancelling")
                              : t("jobs.cancel")}
                          </Button>
                        )}
                        {job.canRetry && (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busy === job.id}
                            onClick={() => void act(job, "retry")}
                          >
                            {t("jobs.retry")}
                          </Button>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
