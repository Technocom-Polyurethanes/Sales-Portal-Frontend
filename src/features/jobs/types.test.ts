import { describe, expect, it } from "vitest"

import {
  isActiveJob,
  isImportCommitResult,
  isTerminalJob,
  type Job,
} from "./types"

const job = (status: Job["status"]): Pick<Job, "status"> => ({ status })

describe("job states", () => {
  it("treats finished jobs as terminal and everything else as active", () => {
    for (const status of ["Succeeded", "Failed", "Cancelled"] as const) {
      expect(isTerminalJob(job(status))).toBe(true)
      expect(isActiveJob(job(status))).toBe(false)
    }

    for (const status of [
      "Queued",
      "Running",
      "Retrying",
      "Interrupted",
    ] as const) {
      expect(isTerminalJob(job(status))).toBe(false)
      expect(isActiveJob(job(status))).toBe(true)
    }
  })
})

describe("isImportCommitResult", () => {
  it("accepts the commit summary and rejects anything else", () => {
    expect(
      isImportCommitResult({
        importId: "i-1",
        created: 2,
        updated: 1,
        skipped: 0,
        failed: 0,
      }),
    ).toBe(true)

    expect(isImportCommitResult(null)).toBe(false)
    expect(isImportCommitResult({ importId: "i-1", created: 2 })).toBe(false)
  })
})
