// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { describe, expect, it, vi } from "vitest"

import { I18nProvider } from "../../../i18n/I18nProvider"
import type { Job } from "../../jobs/types"

import ImportJobCard from "./ImportJobCard"
;(globalThis as {
  IS_REACT_ACT_ENVIRONMENT?: boolean
}).IS_REACT_ACT_ENVIRONMENT = true

const NOW = "2026-12-04T10:00:00.000Z"

function job(overrides: Partial<Job> = {}): Job {
  return {
    id: "job-1",
    type: "import.commit",
    status: "Running",
    progressPercent: 30,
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

function render(props: Partial<Parameters<typeof ImportJobCard>[0]> & { job: Job }) {
  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => {
    root.render(
      <I18nProvider>
        <ImportJobCard
          busy={false}
          onCancel={vi.fn()}
          onRetry={vi.fn()}
          onRestart={vi.fn()}
          {...props}
        />
      </I18nProvider>,
    )
  })
  return {
    container,
    unmount() {
      act(() => root.unmount())
      container.remove()
    },
  }
}

describe("ImportJobCard", () => {
  it("says the server is unreachable without calling the job failed", () => {
    const view = render({ job: job(), unreachable: true })

    expect(view.container.textContent).toContain("Can't reach the server")
    expect(view.container.textContent).toContain("Running")
    expect(view.container.textContent).not.toContain("failed")
    view.unmount()
  })

  it("hides the unreachable notice when the server answers", () => {
    const view = render({ job: job(), unreachable: false })

    expect(view.container.textContent).not.toContain("Can't reach the server")
    view.unmount()
  })

  it("tells the user nothing was saved and offers a retry after a failure", () => {
    const view = render({
      job: job({ status: "Failed", canCancel: false, canRetry: true }),
      unreachable: true,
    })

    expect(view.container.textContent).toContain("nothing was saved")
    expect(view.container.textContent).toContain("Retry import")
    // A terminal job is not "running", so the connection notice no longer applies.
    expect(view.container.textContent).not.toContain("Can't reach the server")
    view.unmount()
  })
})
