// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { Job } from "../../jobs/types"

const jobsApi = vi.hoisted(() => ({
  get: vi.fn(),
  cancel: vi.fn(),
  retry: vi.fn(),
}))
const importApi = vi.hoisted(() => ({
  template: vi.fn(),
  preview: vi.fn(),
  commit: vi.fn(),
}))

vi.mock("../../jobs/api", () => ({ jobsApi }))
vi.mock("../api", () => ({ importApi }))

import { useImportFlow } from "./useImportFlow"
;(globalThis as {
  IS_REACT_ACT_ENVIRONMENT?: boolean
}).IS_REACT_ACT_ENVIRONMENT = true

const NOW = "2026-12-04T10:00:00.000Z"

function job(overrides: Partial<Job> = {}): Job {
  return {
    id: "job-1",
    type: "import.commit",
    status: "Running",
    progressPercent: 10,
    attempt: 1,
    maxAttempts: 3,
    resumable: false,
    cancelRequested: false,
    canCancel: true,
    canRetry: false,
    createdAt: NOW,
    queuedAt: NOW,
    nextAttemptAt: NOW,
    ...overrides,
  }
}

type Flow = ReturnType<typeof useImportFlow>

function mountFlow() {
  const holder: { flow: Flow | null } = { flow: null }
  function Harness() {
    holder.flow = useImportFlow()
    return null
  }
  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => root.render(<Harness />))
  return {
    get flow() {
      return holder.flow as Flow
    },
    unmount() {
      act(() => root.unmount())
      container.remove()
    },
  }
}

/** Walks the flow to the point where Commit can be pressed. */
async function reachPreview(view: ReturnType<typeof mountFlow>) {
  importApi.preview.mockResolvedValue({ importId: "imp-1", rows: [] })
  act(() => view.flow.chooseSource("customers"))
  await act(async () => {
    await view.flow.upload(new File(["a"], "customers.csv"))
  })
}

describe("useImportFlow job handling", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    jobsApi.get.mockReset()
    importApi.preview.mockReset()
    importApi.commit.mockReset()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("follows the job by id when the status read drops right after the 202", async () => {
    const view = mountFlow()
    await reachPreview(view)

    importApi.commit.mockResolvedValue({
      jobId: "job-1",
      status: "Queued",
      statusUrl: "/api/jobs/job-1",
    })
    jobsApi.get.mockRejectedValueOnce(new Error("network down"))

    await act(async () => {
      await view.flow.commit()
    })

    // No error to answer with a second commit; the job is tracked and flagged unreachable.
    expect(view.flow.error).toBeNull()
    expect(view.flow.job?.id).toBe("job-1")
    expect(view.flow.job?.status).toBe("Queued")
    expect(view.flow.unreachable).toBe(true)
    expect(view.flow.step).toBe(3)

    // The connection returns: the next poll replaces the stand-in and clears the flag.
    jobsApi.get.mockResolvedValue(job({ status: "Running", progressPercent: 40 }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000)
    })

    expect(view.flow.unreachable).toBe(false)
    expect(view.flow.job?.status).toBe("Running")
    expect(view.flow.job?.progressPercent).toBe(40)
    view.unmount()
  })

  it("does not mark a running job failed when a poll cannot reach the server", async () => {
    const view = mountFlow()
    await reachPreview(view)

    importApi.commit.mockResolvedValue({
      jobId: "job-1",
      status: "Running",
      statusUrl: "/api/jobs/job-1",
    })
    jobsApi.get.mockResolvedValueOnce(job())
    await act(async () => {
      await view.flow.commit()
    })
    expect(view.flow.unreachable).toBe(false)

    jobsApi.get.mockRejectedValue(new Error("network down"))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000)
    })

    expect(view.flow.unreachable).toBe(true)
    expect(view.flow.job?.status).toBe("Running")
    expect(view.flow.error).toBeNull()
    view.unmount()
  })

  it("stops polling once the job is terminal", async () => {
    const view = mountFlow()
    await reachPreview(view)

    importApi.commit.mockResolvedValue({
      jobId: "job-1",
      status: "Running",
      statusUrl: "/api/jobs/job-1",
    })
    jobsApi.get.mockResolvedValueOnce(job())
    await act(async () => {
      await view.flow.commit()
    })

    jobsApi.get.mockResolvedValue(
      job({ status: "Failed", canCancel: false, canRetry: true }),
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000)
    })
    expect(view.flow.job?.status).toBe("Failed")

    const callsAtFailure = jobsApi.get.mock.calls.length
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000)
    })
    expect(jobsApi.get.mock.calls.length).toBe(callsAtFailure)
    view.unmount()
  })

  it("turns a succeeded job into the result summary", async () => {
    const view = mountFlow()
    await reachPreview(view)

    importApi.commit.mockResolvedValue({
      jobId: "job-1",
      status: "Running",
      statusUrl: "/api/jobs/job-1",
    })
    jobsApi.get.mockResolvedValueOnce(job())
    await act(async () => {
      await view.flow.commit()
    })

    jobsApi.get.mockResolvedValue(
      job({
        status: "Succeeded",
        progressPercent: 100,
        canCancel: false,
        result: { importId: "imp-1", created: 2, updated: 1, skipped: 0, failed: 0 },
      }),
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000)
    })

    expect(view.flow.result?.created).toBe(2)
    expect(view.flow.job).toBeNull()
    view.unmount()
  })
})
