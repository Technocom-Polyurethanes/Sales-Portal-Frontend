// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const sileo = vi.hoisted(() => ({
  success: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}))

vi.mock("sileo", () => ({
  sileo,
  Toaster: () => null,
}))

import { auditApi } from "../api"
import { ApiError } from "../../../lib/api/types"

import { createAuditHarness } from "./auditTestSetup"

describe("activity log export failures", () => {
  const h = createAuditHarness()

  beforeEach(() => {
    h.reset()
    vi.clearAllMocks()
  })
  afterEach(async () => h.dispose())

  it("shows a failure message when the export request fails", async () => {
    const failure = vi
      .spyOn(auditApi, "exportCsv")
      .mockRejectedValue(new Error("boom"))

    await h.mount()
    await h.waitUntil(() => h.tableText().includes("Changed offer status"))
    await h.click(h.findButton(h.byText("Export CSV")))

    await h.waitUntil(() => sileo.error.mock.calls.length > 0)
    expect(sileo.error).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Could not export the activity log" }),
    )
    expect(sileo.warning).not.toHaveBeenCalled()
    failure.mockRestore()
  })

  it("tells the user to run the export again when the file expired", async () => {
    const expired = vi
      .spyOn(auditApi, "exportCsv")
      .mockRejectedValue(new ApiError("gone", 410))

    await h.mount()
    await h.waitUntil(() => h.tableText().includes("Changed offer status"))
    await h.click(h.findButton(h.byText("Export CSV")))

    await h.waitUntil(() => sileo.error.mock.calls.length > 0)
    expect(sileo.error).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "This export has expired. Run it again.",
      }),
    )
    expired.mockRestore()
  })
})
