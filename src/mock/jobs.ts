import type { Job, JobStatus } from "../features/jobs/types"
import type { ImportResult } from "../features/import/types"
import { ApiError } from "../lib/api/types"

import { commit } from "./import"

type MockJob = Job & { importId?: string }

const jobs: MockJob[] = []
let sequence = 0

const now = () => new Date().toISOString()

function toDto(job: MockJob): Job {
  const { importId: _importId, ...rest } = job
  return structuredClone(rest)
}

function touch(job: MockJob, patch: Partial<Job>) {
  Object.assign(job, patch)
  job.canCancel = !["Succeeded", "Failed", "Cancelled"].includes(job.status)
  job.canRetry = ["Failed", "Cancelled", "Interrupted"].includes(job.status)
}

function fail(job: MockJob, message: string) {
  touch(job, {
    status: "Failed",
    progressPercent: 100,
    errorCode: "job.failed",
    errorMessage: message,
    finishedAt: now(),
  })
}

function run(job: MockJob) {
  if (job.status !== "Queued") return
  if (job.cancelRequested) {
    touch(job, { status: "Cancelled", finishedAt: now() })
    return
  }

  touch(job, {
    status: "Running",
    progressPercent: 15,
    progressMessage: "Starting the import.",
    startedAt: now(),
    attempt: job.attempt + 1,
  })

  setTimeout(() => {
    if (job.cancelRequested) {
      touch(job, { status: "Cancelled", finishedAt: now() })
      return
    }
    if (!job.importId) {
      fail(job, "The job payload has no import id.")
      return
    }
    try {
      const result = commit(job.importId) as ImportResult
      touch(job, {
        status: "Succeeded",
        progressPercent: 100,
        progressMessage: null,
        result: { ...result },
        finishedAt: now(),
      })
    } catch (cause) {
      fail(
        job,
        cause instanceof Error ? cause.message : "The import failed.",
      )
    }
  }, 1_200)
}

function find(id: string): MockJob {
  const job = jobs.find((candidate) => candidate.id === id)
  if (!job) throw new ApiError("Job not found.", 404)
  return job
}

export function queueImportCommit(importId: string): Job {
  const stamp = now()
  const job: MockJob = {
    id: `job-${Date.now()}-${++sequence}`,
    type: "import.commit",
    status: "Queued",
    progressPercent: 0,
    progressMessage: null,
    errorCode: null,
    errorMessage: null,
    attempt: 0,
    maxAttempts: 3,
    resumable: false,
    cancelRequested: false,
    canCancel: true,
    canRetry: false,
    result: null,
    createdAt: stamp,
    queuedAt: stamp,
    startedAt: null,
    finishedAt: null,
    nextAttemptAt: stamp,
    importId,
  }
  jobs.unshift(job)
  setTimeout(() => run(job), 800)
  return toDto(job)
}

export function listJobs(limit = 20): Job[] {
  return jobs.slice(0, Math.max(1, limit)).map(toDto)
}

export function getJob(id: string): Job {
  return toDto(find(id))
}

export function cancelJob(id: string): Job {
  const job = find(id)
  if (["Succeeded", "Failed", "Cancelled"].includes(job.status)) return toDto(job)

  job.cancelRequested = true
  if (job.status === "Queued" || job.status === "Retrying") {
    touch(job, { status: "Cancelled", finishedAt: now() })
  }
  return toDto(job)
}

export function retryJob(id: string): Job {
  const job = find(id)
  if (!["Failed", "Cancelled", "Interrupted"].includes(job.status)) {
    return toDto(job)
  }

  const stamp = now()
  touch(job, {
    status: "Queued",
    progressPercent: 0,
    progressMessage: null,
    errorCode: null,
    errorMessage: null,
    cancelRequested: false,
    attempt: 0,
    queuedAt: stamp,
    startedAt: null,
    finishedAt: null,
    nextAttemptAt: stamp,
    result: null,
  })
  setTimeout(() => run(job), 800)
  return toDto(job)
}

/** Kept for the status endpoint: the counts the real queue exposes. */
export function queueCounts(): Record<string, number> {
  const count = (status: JobStatus) =>
    jobs.filter((job) => job.status === status).length

  return {
    queued: count("Queued"),
    running: count("Running"),
    retrying: count("Retrying"),
    failed: count("Failed"),
    succeeded: count("Succeeded"),
  }
}
