import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type Jobs = typeof import("./jobs")

async function freshJobs(): Promise<Jobs> {
  vi.resetModules()
  return import("./jobs")
}

describe("mock job queue", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.doMock("./import", () => ({
      commit: vi.fn(() => ({
        importId: "import-1",
        created: 3,
        updated: 1,
        skipped: 0,
        failed: 0,
      })),
    }))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.doUnmock("./import")
  })

  it("moves a queued import from Queued to Running to Succeeded", async () => {
    const jobs = await freshJobs()
    const queued = jobs.queueImportCommit("import-1")

    expect(queued.status).toBe("Queued")
    expect(queued.canCancel).toBe(true)

    await vi.advanceTimersByTimeAsync(800)
    expect(jobs.getJob(queued.id).status).toBe("Running")

    await vi.advanceTimersByTimeAsync(1_200)
    const done = jobs.getJob(queued.id)
    expect(done.status).toBe("Succeeded")
    expect(done.progressPercent).toBe(100)
    expect(done.result).toMatchObject({ created: 3, updated: 1 })
    expect(done.canRetry).toBe(false)
  })

  it("cancels a queued job and lets the user retry it", async () => {
    const jobs = await freshJobs()
    const queued = jobs.queueImportCommit("import-1")

    const cancelled = jobs.cancelJob(queued.id)
    expect(cancelled.status).toBe("Cancelled")
    expect(cancelled.canRetry).toBe(true)

    const retried = jobs.retryJob(queued.id)
    expect(retried.status).toBe("Queued")
    expect(retried.canCancel).toBe(true)

    await vi.advanceTimersByTimeAsync(2_000)
    expect(jobs.getJob(queued.id).status).toBe("Succeeded")
  })

  it("lists the newest job first and honours the limit", async () => {
    const jobs = await freshJobs()
    jobs.queueImportCommit("import-1")
    const second = jobs.queueImportCommit("import-2")

    const listed = jobs.listJobs(1)
    expect(listed).toHaveLength(1)
    expect(listed[0].id).toBe(second.id)
  })
})
