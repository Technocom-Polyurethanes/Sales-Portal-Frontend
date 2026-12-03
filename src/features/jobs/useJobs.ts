import { useEffect, useMemo } from "react"

import { useAsyncData } from "../../lib/hooks/useAsyncData"

import { jobsApi } from "./api"
import { isActiveJob, type Job } from "./types"

const POLL_MS = 3_000

/** The caller's newest jobs. Polls while one is unfinished; live events cover the rest. */
export function useJobs(limit = 20, pollMs = POLL_MS) {
  const jobs = useAsyncData(() => jobsApi.list(limit), [limit], {
    live: ["jobs"],
  })

  const activeCount = useMemo(
    () => (jobs.data ?? []).filter(isActiveJob).length,
    [jobs.data],
  )

  useEffect(() => {
    if (activeCount === 0) return
    const timer = setInterval(jobs.refresh, pollMs)
    return () => clearInterval(timer)
  }, [activeCount, jobs.refresh, pollMs])

  return { ...jobs, activeCount }
}

export type { Job }
