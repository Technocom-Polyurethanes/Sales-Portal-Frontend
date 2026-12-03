/** The job states shared with the backend. */
export type JobStatus =
  | "Queued"
  | "Running"
  | "Succeeded"
  | "Failed"
  | "Cancelled"
  | "Retrying"
  | "Interrupted"

export const TERMINAL_JOB_STATUSES: readonly JobStatus[] = [
  "Succeeded",
  "Failed",
  "Cancelled",
]

export function isTerminalJob(job: Pick<Job, "status">): boolean {
  return TERMINAL_JOB_STATUSES.includes(job.status)
}

export function isActiveJob(job: Pick<Job, "status">): boolean {
  return !isTerminalJob(job)
}

export type Job = {
  id: string
  type: string
  status: JobStatus
  progressPercent: number
  progressMessage?: string | null
  errorCode?: string | null
  errorMessage?: string | null
  attempt: number
  maxAttempts: number
  resumable: boolean
  cancelRequested: boolean
  canCancel: boolean
  canRetry: boolean
  result?: Record<string, unknown> | null
  createdAt: string
  queuedAt: string
  startedAt?: string | null
  finishedAt?: string | null
  nextAttemptAt: string
}

/** The handle returned by an endpoint that queued a job. */
export type JobAccepted = {
  jobId: string
  status: JobStatus
  statusUrl: string
}

export type ImportCommitResult = {
  importId: string
  created: number
  updated: number
  skipped: number
  failed: number
}

export function isImportCommitResult(
  value: unknown,
): value is ImportCommitResult {
  if (!value || typeof value !== "object") return false
  const result = value as Record<string, unknown>
  return (
    typeof result.importId === "string" &&
    typeof result.created === "number" &&
    typeof result.updated === "number" &&
    typeof result.skipped === "number" &&
    typeof result.failed === "number"
  )
}
