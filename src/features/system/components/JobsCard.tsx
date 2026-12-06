import Badge from "../../../components/ui/Badge"
import { useTranslation } from "../../../i18n/I18nProvider"
import type { Locale } from "../../../lib/formatters/locale"
import { formatNumber, formatRelative, formatDuration } from "../../../lib/formatters/relative"
import type { SystemJob, SystemQueue } from "../types"

import DetailRow from "./DetailRow"
import { msText, stateTone } from "./insight"
import StatusCard from "./StatusCard"

export default function JobsCard({
  jobs,
  queue,
  now,
  locale,
}: {
  jobs?: SystemJob[]
  /** Counts of the durable job queue; absent on a backend that predates it. */
  queue?: SystemQueue
  now: number
  locale: Locale
}) {
  const { t } = useTranslation()
  const rows = jobs ?? []
  const resultLabel = (result?: string | null) => {
    if (!result) return "—"
    if (result === "success") return t("system.results.success")
    if (result === "failure") return t("system.results.failure")
    return result
  }

  return (
    <StatusCard
      title={t("system.cards.jobs")}
      headline={formatNumber(rows.length, locale)}
    >
      {queue && (
        <dl
          aria-label={t("system.queue.title")}
          className="mb-4 space-y-2.5 border-b border-line-soft pb-4"
        >
          <DetailRow
            label={t("system.queue.queued")}
            value={formatNumber(queue.queued ?? 0, locale)}
          />
          <DetailRow
            label={t("system.queue.running")}
            value={formatNumber(queue.running ?? 0, locale)}
          />
          <DetailRow
            label={t("system.queue.retrying")}
            value={formatNumber(queue.retrying ?? 0, locale)}
          />
          <DetailRow
            label={t("system.queue.failed")}
            value={
              <span
                className={(queue.failed ?? 0) > 0 ? "text-danger" : "text-muted"}
              >
                {formatNumber(queue.failed ?? 0, locale)}
              </span>
            }
          />
          {queue.oldestQueuedAgeSeconds != null && (
            <DetailRow
              label={t("system.queue.oldestQueuedAge")}
              value={formatDuration(queue.oldestQueuedAgeSeconds * 1000, locale, t)}
            />
          )}
          {queue.lastWorkerHeartbeatAt && (
            <DetailRow
              label={t("system.queue.lastWorkerHeartbeat")}
              value={
                <>
                  {formatRelative(queue.lastWorkerHeartbeatAt, now, locale)}
                  {queue.workerDegraded && (
                    <Badge variant="rejected" className="ml-2 text-xs">
                      {t("system.queue.workerDegraded")}
                    </Badge>
                  )}
                </>
              }
            />
          )}
        </dl>
      )}
      {rows.length === 0 ? (
        <p className="text-sm text-muted">—</p>
      ) : (
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full min-w-136 text-start text-xs">
            <thead className="text-muted">
              <tr>
                <th scope="col" className="px-1 pb-2 font-semibold">
                  {t("system.labels.job")}
                </th>
                <th scope="col" className="px-1 pb-2 font-semibold">
                  {t("system.labels.lastRun")}
                </th>
                <th scope="col" className="px-1 pb-2 font-semibold">
                  {t("system.labels.duration")}
                </th>
                <th scope="col" className="px-1 pb-2 font-semibold">
                  {t("system.labels.result")}
                </th>
                <th scope="col" className="px-1 pb-2 font-semibold">
                  {t("system.labels.nextRun")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {rows.map((job) => (
                <tr key={job.name} className="align-top text-ink">
                  <th scope="row" className="px-1 py-2 text-start font-medium">
                    {job.name}
                  </th>
                  <td className="px-1 py-2 text-muted">
                    {formatRelative(job.lastRunAt, now, locale) || "—"}
                  </td>
                  <td className="px-1 py-2" dir="ltr">
                    {msText(job.durationMs, locale, t)}
                  </td>
                  <td className="px-1 py-2">
                    <Badge
                      variant={
                        job.result === "running"
                          ? "issued"
                          : stateTone(job.result)
                      }
                    >
                      {resultLabel(job.result)}
                    </Badge>
                  </td>
                  <td className="px-1 py-2 text-muted">
                    {formatRelative(job.nextRunAt, now, locale) || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </StatusCard>
  )
}
