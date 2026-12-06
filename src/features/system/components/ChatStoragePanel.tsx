import { useCallback, useEffect, useRef, useState } from "react"

import Button from "../../../components/ui/Button"
import Card from "../../../components/ui/Card"
import Dialog from "../../../components/ui/Dialog"
import Icon from "../../../components/ui/Icon"
import { useToast } from "../../../components/ui/ToastProvider"
import { useTranslation } from "../../../i18n/I18nProvider"
import { chatApi } from "../../chat/api"
import { formatFileSize } from "../../chat/format"
import type {
  ChatPurgeCriteria,
  ChatPurgeJob,
  ChatPurgePreview,
  ChatStorageStats,
} from "../../chat/types"

const AGE_OPTIONS = [30, 90, 180, 365]
const POLL_MS = 2000

/**
 * Admin chat storage panel for System status. It only ever shows aggregates: no file names,
 * senders, conversations or contents.
 */
export default function ChatStoragePanel() {
  const { t } = useTranslation()
  const { notify } = useToast()
  const [stats, setStats] = useState<ChatStorageStats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const [olderThanDays, setOlderThanDays] = useState(90)
  const [customDays, setCustomDays] = useState("")
  const [kinds, setKinds] = useState<("image" | "document")[]>([])
  const [minSizeMb, setMinSizeMb] = useState("")
  const [scopes, setScopes] = useState<("chat" | "announcement")[]>(["chat", "announcement"])

  const [preview, setPreview] = useState<ChatPurgePreview | null>(null)
  const [previewCriteria, setPreviewCriteria] = useState<ChatPurgeCriteria | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [job, setJob] = useState<ChatPurgeJob | null>(null)
  const [starting, setStarting] = useState(false)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setStats(await chatApi.storage())
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [])

  const criteria = (): ChatPurgeCriteria => ({
    olderThanDays: customDays ? Number(customDays) : olderThanDays,
    kinds: kinds.length > 0 ? kinds : undefined,
    minSizeBytes: minSizeMb ? Math.round(Number(minSizeMb) * 1024 * 1024) : undefined,
    scopes,
  })

  const validDays = (() => {
    const days = customDays ? Number(customDays) : olderThanDays
    return Number.isFinite(days) && days >= 7
  })()

  // The preview describes the criteria it was run with: changing any field invalidates it,
  // so the irreversible purge can never delete more than what the admin saw.
  useEffect(() => {
    setPreview(null)
    setPreviewCriteria(null)
  }, [olderThanDays, customDays, kinds, minSizeMb, scopes])

  const runPreview = async () => {
    const snapshot = criteria()
    try {
      setPreview(await chatApi.purgePreview(snapshot))
      setPreviewCriteria(snapshot)
      setConfirmOpen(false)
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error")
    }
  }

  const startPurge = async () => {
    const snapshot = previewCriteria
    if (!snapshot) return
    setStarting(true)
    try {
      const started = await chatApi.startPurge(snapshot)
      setJob(started)
      setConfirmOpen(false)
      pollRef.current = setInterval(async () => {
        try {
          const latest = await chatApi.purgeJob(started.jobId)
          setJob(latest)
          if (latest.status === "completed" || latest.status === "failed") {
            if (pollRef.current) clearInterval(pollRef.current)
            pollRef.current = null
            void load()
          }
        } catch {
          // Keep the last known state; the next poll retries.
        }
      }, POLL_MS)
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error")
    } finally {
      setStarting(false)
    }
  }

  const diskUsedPercent =
    stats && stats.diskTotalBytes > 0
      ? Math.min(100, Math.round(((stats.diskTotalBytes - stats.diskFreeBytes) / stats.diskTotalBytes) * 100))
      : 0

  return (
    <Card
      title={t("chat.storage.title")}
      actions={
        <span className="text-xs text-muted">{t("chat.storage.adminOnly")}</span>
      }
    >
      {loading && !stats ? (
        <p role="status" aria-busy="true" className="text-sm text-muted">
          {t("common.loading")}
        </p>
      ) : error ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-sm text-danger">{error}</p>
          <Button size="sm" onClick={() => void load()}>{t("common.retry")}</Button>
        </div>
      ) : stats ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-muted">{t("chat.storage.used")}</p>
              <p className="font-semibold text-ink">
                {formatFileSize(stats.totalBytes)} · {t("chat.storage.files", { count: stats.totalFiles })}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">{t("chat.storage.disk")}</p>
              <p className="font-semibold text-ink">
                {t("chat.storage.diskFree", {
                  free: formatFileSize(stats.diskFreeBytes),
                  total: formatFileSize(stats.diskTotalBytes),
                })}
              </p>
            </div>
          </div>

          <div
            role="meter"
            aria-label={t("chat.storage.disk")}
            aria-valuenow={diskUsedPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 w-full overflow-hidden rounded-full bg-surface-soft"
          >
            <span className="block h-full bg-primary" style={{ width: `${diskUsedPercent}%` }} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-semibold text-muted">{t("chat.storage.byAge")}</p>
              <ul className="space-y-1 text-xs text-ink">
                {stats.byAge.map((bucket) => (
                  <li key={bucket.label} className="flex items-center justify-between gap-2">
                    <span>{bucket.label}</span>
                    <span className="text-muted">
                      {bucket.files} · {formatFileSize(bucket.bytes)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold text-muted">{t("chat.storage.byKind")}</p>
              <ul className="space-y-1 text-xs text-ink">
                <li className="flex items-center justify-between gap-2">
                  <span>{t("chat.storage.images")}</span>
                  <span className="text-muted">
                    {stats.byKind.image.files} · {formatFileSize(stats.byKind.image.bytes)}
                  </span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span>{t("chat.storage.documents")}</span>
                  <span className="text-muted">
                    {stats.byKind.document.files} · {formatFileSize(stats.byKind.document.bytes)}
                  </span>
                </li>
              </ul>
            </div>
          </div>

          <hr className="border-line-soft" />

          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold text-ink">{t("chat.storage.cleanup")}</p>

            <div className="flex flex-wrap items-end gap-3 text-sm">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted">{t("chat.storage.olderThan")}</span>
                <select
                  value={AGE_OPTIONS.includes(olderThanDays) ? olderThanDays : ""}
                  onChange={(event) => {
                    setOlderThanDays(Number(event.target.value))
                    setCustomDays("")
                  }}
                  className="h-9 rounded-lg border border-line bg-surface px-2 text-sm text-ink"
                >
                  {AGE_OPTIONS.map((days) => (
                    <option key={days} value={days}>{t("chat.storage.days", { count: days })}</option>
                  ))}
                  {!AGE_OPTIONS.includes(olderThanDays) && <option value="">{t("chat.storage.custom")}</option>}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted">{t("chat.storage.customDays")}</span>
                <input
                  type="number"
                  min={7}
                  inputMode="numeric"
                  value={customDays}
                  onChange={(event) => setCustomDays(event.target.value)}
                  placeholder="7"
                  className="h-9 w-24 rounded-lg border border-line bg-surface px-2 text-sm text-ink"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted">{t("chat.storage.minSize")}</span>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={minSizeMb}
                  onChange={(event) => setMinSizeMb(event.target.value)}
                  placeholder="MB"
                  className="h-9 w-24 rounded-lg border border-line bg-surface px-2 text-sm text-ink"
                />
              </label>
            </div>

            <fieldset className="flex flex-wrap gap-4 text-sm">
              <legend className="mb-1 text-xs text-muted">{t("chat.storage.kinds")}</legend>
              {(["image", "document"] as const).map((kind) => (
                <label key={kind} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={kinds.includes(kind)}
                    onChange={(event) =>
                      setKinds((current) =>
                        event.target.checked
                          ? [...current, kind]
                          : current.filter((item) => item !== kind),
                      )
                    }
                  />
                  {kind === "image" ? t("chat.storage.images") : t("chat.storage.documents")}
                </label>
              ))}
            </fieldset>

            <fieldset className="flex flex-wrap gap-4 text-sm">
              <legend className="mb-1 text-xs text-muted">{t("chat.storage.scopes")}</legend>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={scopes.includes("chat")}
                  onChange={(event) =>
                    setScopes((current) =>
                      event.target.checked ? [...current, "chat"] : current.filter((item) => item !== "chat"),
                    )
                  }
                />
                {t("chat.storage.scopeChat")}
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={scopes.includes("announcement")}
                  onChange={(event) =>
                    setScopes((current) =>
                      event.target.checked
                        ? [...current, "announcement"]
                        : current.filter((item) => item !== "announcement"),
                    )
                  }
                />
                {t("chat.storage.scopeAnnouncement")}
              </label>
            </fieldset>

            {!validDays && <p className="text-xs text-danger">{t("chat.storage.daysMin")}</p>}

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => void runPreview()} disabled={!validDays || scopes.length === 0}>
                {t("chat.storage.preview")}
              </Button>
              {preview && (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setConfirmOpen(true)}
                  disabled={preview.files === 0 || job?.status === "running" || job?.status === "queued"}
                >
                  {t("chat.storage.delete", { files: preview.files })}
                </Button>
              )}
            </div>

            {preview && (
              <p aria-live="polite" className="text-sm text-ink">
                {t("chat.storage.previewResult", {
                  files: preview.files,
                  size: formatFileSize(preview.bytes),
                })}
              </p>
            )}

            {job && (
              <div role="status" className="rounded-lg border border-line-soft bg-page p-3 text-sm">
                <p className="flex items-center gap-2 font-medium text-ink">
                  <Icon name="pulse" size={15} />
                  {job.status === "completed"
                    ? t("chat.storage.done", {
                        files: job.filesDone,
                        size: formatFileSize(job.bytesFreed),
                      })
                    : job.status === "failed"
                      ? t("chat.storage.failed", { error: job.error ?? "—" })
                      : t("chat.storage.running", { done: job.filesDone, total: job.filesTotal })}
                </p>
                {job.status !== "failed" && (
                  <div
                    className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-soft"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={job.filesTotal}
                    aria-valuenow={job.filesDone}
                  >
                    <span
                      className="block h-full bg-primary transition-[width]"
                      style={{
                        width: `${job.filesTotal > 0 ? Math.round((job.filesDone / job.filesTotal) * 100) : 0}%`,
                      }}
                    />
                  </div>
                )}
                {job.status === "failed" && (
                  <Button size="sm" className="mt-2" onClick={() => void runPreview()}>
                    {t("chat.storage.retry")}
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">{t("chat.storage.empty")}</p>
      )}

      <Dialog
        open={confirmOpen}
        title={t("chat.storage.confirmTitle")}
        onClose={() => setConfirmOpen(false)}
        footer={
          <>
            <Button onClick={() => setConfirmOpen(false)}>{t("common.cancel")}</Button>
            <Button
              variant="danger"
              loading={starting}
              onClick={() => void startPurge()}
            >
              {t("chat.storage.confirmAction", { files: preview?.files ?? 0 })}
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink">
          {t("chat.storage.confirmBody", {
            files: preview?.files ?? 0,
            size: formatFileSize(preview?.bytes ?? 0),
          })}
        </p>
      </Dialog>
    </Card>
  )
}
