import Badge, { type BadgeVariant } from "../../../components/ui/Badge"
import Button from "../../../components/ui/Button"
import Card from "../../../components/ui/Card"
import Icon from "../../../components/ui/Icon"
import { useTranslation } from "../../../i18n/I18nProvider"
import type { TranslationKey } from "../../../i18n/types"
import { isActiveJob, type Job, type JobStatus } from "../../jobs/types"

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

export type ImportJobCardProps = {
  job: Job
  busy: boolean
  /** Status refreshes are failing; the job may still be running. */
  unreachable?: boolean
  onCancel: () => void
  onRetry: () => void
  onRestart: () => void
}

/** Step 3 for a queued commit: progress, failure and the way out. */
export default function ImportJobCard({
  job,
  busy,
  unreachable = false,
  onCancel,
  onRetry,
  onRestart,
}: ImportJobCardProps) {
  const { t } = useTranslation()
  const active = isActiveJob(job)

  return (
    <Card title={t("import.job.title")}>
      <div role="status" aria-live="polite" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-ink">
            {active ? t("import.job.runningHint") : t(STATUS_KEYS[job.status])}
          </p>
          <Badge variant={TONES[job.status]}>
            {t(STATUS_KEYS[job.status])}
          </Badge>
        </div>

        {active && (
          <div className="flex items-center gap-3">
            <div
              role="progressbar"
              aria-label={t("import.job.title")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={job.progressPercent}
              className="h-2 flex-1 overflow-hidden rounded-full bg-line-soft"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-200 motion-reduce:transition-none"
                style={{ width: `${job.progressPercent}%` }}
              />
            </div>
            <span className="text-xs text-muted">{job.progressPercent}%</span>
          </div>
        )}

        {active && unreachable && (
          <p className="rounded-md border border-line bg-line-soft px-4 py-3 text-sm text-muted">
            {t("import.job.unreachable")}
          </p>
        )}

        {job.status === "Failed" && (
          <p className="rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
            {t("import.job.failedHint")}
          </p>
        )}

        {job.status === "Cancelled" && (
          <p className="text-sm text-muted">{t("import.job.cancelledHint")}</p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {job.canCancel && (
            <Button
              variant="subtle-danger"
              loading={busy}
              disabled={job.cancelRequested}
              onClick={onCancel}
            >
              {job.cancelRequested
                ? t("jobs.cancelling")
                : t("import.job.cancel")}
            </Button>
          )}
          {job.canRetry && (
            <Button variant="primary" loading={busy} onClick={onRetry}>
              {t("import.job.retry")}
            </Button>
          )}
          {!active && (
            <Button
              variant="secondary"
              onClick={onRestart}
              icon={<Icon name="import" size={15} />}
            >
              {t("import.result.restart")}
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}
