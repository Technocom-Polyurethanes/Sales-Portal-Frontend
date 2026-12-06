import { useCallback, useEffect, useRef, useState } from "react"

import { invalidate } from "../../../lib/cache/queryCache"
import { downloadCsv } from "../../../lib/import/csv"
import { jobsApi } from "../../jobs/api"
import {
  isImportCommitResult,
  isTerminalJob,
  pendingJob,
  type Job,
} from "../../jobs/types"
import { importApi } from "../api"
import type { ImportPreview, ImportResult, ImportSource } from "../types"
import { uploadProgressView, type UploadProgressView } from "../uploadProgress"

export type ImportStep = 1 | 2 | 3

/** Drives the three steps of an import: source, preview, commit. */
export function useImportFlow() {
  const [source, setSourceState] = useState<ImportSource | null>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [job, setJob] = useState<Job | null>(null)
  // True while status refreshes fail; the job itself may be running fine on the server.
  const [unreachable, setUnreachable] = useState(false)
  const [busy, setBusy] = useState<
    "template" | "preview" | "commit" | "job" | null
  >(null)
  const [error, setError] = useState<Error | null>(null)
  const [fileName, setFileName] = useState("")
  const [progress, setProgress] = useState<UploadProgressView | null>(null)
  const uploadStartedAt = useRef(0)

  const step: ImportStep = result || job ? 3 : preview ? 2 : 1

  const chooseSource = useCallback((next: ImportSource) => {
    setSourceState(next)
    setError(null)
  }, [])

  const downloadTemplate = useCallback(async () => {
    if (!source) return
    setBusy("template")
    setError(null)
    try {
      const csv = await importApi.template(source)
      downloadCsv(`${source}-template.csv`, csv)
    } catch (cause) {
      setError(cause instanceof Error ? cause : new Error(String(cause)))
    } finally {
      setBusy(null)
    }
  }, [source])

  const upload = useCallback(
    async (file: File) => {
      if (!source) return
      setBusy("preview")
      setError(null)
      setFileName(file.name)
      uploadStartedAt.current = Date.now()
      setProgress(uploadProgressView({ loaded: 0, total: file.size }, 0))
      try {
        setPreview(
          await importApi.preview(source, file, (next) => {
            setProgress(
              uploadProgressView(next, Date.now() - uploadStartedAt.current),
            )
          }),
        )
      } catch (cause) {
        setError(cause instanceof Error ? cause : new Error(String(cause)))
      } finally {
        setProgress(null)
        setBusy(null)
      }
    },
    [source],
  )

  const commit = useCallback(async () => {
    if (!preview) return
    setBusy("commit")
    setError(null)
    try {
      const response = await importApi.commit(preview.importId, true)
      if ("jobId" in response) {
        try {
          setJob(await jobsApi.get(response.jobId))
        } catch {
          // The server accepted the job but we could not read it yet. Track it by id
          // and keep polling instead of showing an error the user might answer by
          // committing a second time.
          setJob(pendingJob(response, "import.commit"))
          setUnreachable(true)
        }
      } else {
        setResult(response)
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause : new Error(String(cause)))
    } finally {
      setBusy(null)
    }
  }, [preview])

  // Follow a queued job until it finishes; the terminal result fills the summary.
  useEffect(() => {
    if (!job || isTerminalJob(job)) return
    const timer = setInterval(async () => {
      try {
        const next = await jobsApi.get(job.id)
        setUnreachable(false)
        setJob(next)
      } catch {
        // Keep polling and say so: a dropped refresh is not a failed job.
        setUnreachable(true)
      }
    }, 2_000)
    return () => clearInterval(timer)
  }, [job])

  useEffect(() => {
    if (!job || job.status !== "Succeeded") return
    if (!isImportCommitResult(job.result)) return
    invalidate("customers", "materials", "banks", "catalog")
    setResult(job.result)
    setJob(null)
  }, [job])

  const cancelJob = useCallback(async () => {
    if (!job || busy) return
    setBusy("job")
    setError(null)
    try {
      setJob(await jobsApi.cancel(job.id))
    } catch (cause) {
      setError(cause instanceof Error ? cause : new Error(String(cause)))
    } finally {
      setBusy(null)
    }
  }, [busy, job])

  const retryJob = useCallback(async () => {
    if (!job || busy) return
    setBusy("job")
    setError(null)
    try {
      setJob(await jobsApi.retry(job.id))
    } catch (cause) {
      setError(cause instanceof Error ? cause : new Error(String(cause)))
    } finally {
      setBusy(null)
    }
  }, [busy, job])

  const back = useCallback(() => {
    setError(null)
    if (preview) {
      setPreview(null)
      setFileName("")
    } else {
      setSourceState(null)
    }
  }, [preview])

  const reset = useCallback(() => {
    setSourceState(null)
    setPreview(null)
    setResult(null)
    setJob(null)
    setUnreachable(false)
    setFileName("")
    setError(null)
    setProgress(null)
  }, [])

  return {
    source,
    step,
    preview,
    result,
    job,
    unreachable,
    busy,
    error,
    fileName,
    progress,
    chooseSource,
    downloadTemplate,
    upload,
    commit,
    cancelJob,
    retryJob,
    back,
    reset,
  }
}
