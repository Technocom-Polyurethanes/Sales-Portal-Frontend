// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { describe, expect, it } from "vitest"

import { I18nProvider } from "../../../i18n/I18nProvider"

import JobsCard from "./JobsCard"
;(globalThis as {
  IS_REACT_ACT_ENVIRONMENT?: boolean
}).IS_REACT_ACT_ENVIRONMENT = true

describe("JobsCard", () => {
  it("uses the blue badge for a running job", () => {
    const container = document.createElement("div")
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <I18nProvider>
          <JobsCard
            jobs={[{ name: "notification-publisher", result: "running" }]}
            now={Date.parse("2026-11-28T10:00:00.000Z")}
            locale="en-US"
          />
        </I18nProvider>,
      )
    })

    const badge = Array.from(container.querySelectorAll("span")).find(
      (span) => span.textContent === "running",
    )
    expect(badge?.className).toContain("bg-primary-soft")

    const headings = [...container.querySelectorAll("thead th")].map(
      (cell) => cell.textContent,
    )
    expect(headings).toEqual([
      "Job",
      "Last run",
      "Duration",
      "Result",
      "Next run",
    ])

    act(() => root.unmount())
    container.remove()
  })

  it("gives the last run its own cell under its header", () => {
    const container = document.createElement("div")
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <I18nProvider>
          <JobsCard
            jobs={[
              {
                name: "notification-publisher",
                lastRunAt: "2026-11-28T09:58:00.000Z",
                result: "success",
              },
            ]}
            now={Date.parse("2026-11-28T10:00:00.000Z")}
            locale="en-US"
          />
        </I18nProvider>,
      )
    })

    const headers = container.querySelectorAll("thead th")
    const cells = container.querySelectorAll("tbody tr:first-child > :is(th, td)")
    expect(cells.length).toBe(headers.length)
    expect(cells[1].textContent).toContain("2 minutes ago")

    act(() => root.unmount())
    container.remove()
  })

  it("shows the job queue counts and marks failed jobs", () => {
    const container = document.createElement("div")
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <I18nProvider>
          <JobsCard
            jobs={[]}
            queue={{ queued: 3, running: 1, retrying: 2, failed: 4 }}
            now={Date.parse("2026-11-28T10:00:00.000Z")}
            locale="en-US"
          />
        </I18nProvider>,
      )
    })

    const queue = container.querySelector('dl[aria-label="Job queue"]')
    expect(queue).not.toBeNull()
    const rows = [...(queue?.querySelectorAll("div") ?? [])].map((row) =>
      row.textContent?.replace(/\s+/g, " ").trim(),
    )
    expect(rows).toEqual([
      "Waiting3",
      "Running now1",
      "Waiting to retry2",
      "Failed4",
    ])
    const failed = queue?.querySelectorAll("dd")[3]?.querySelector("span")
    expect(failed?.className).toContain("text-danger")

    act(() => root.unmount())
    container.remove()
  })

  it("still renders when the backend sends no queue", () => {
    const container = document.createElement("div")
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <I18nProvider>
          <JobsCard
            jobs={[{ name: "audit-writer", result: "success" }]}
            now={Date.parse("2026-11-28T10:00:00.000Z")}
            locale="en-US"
          />
        </I18nProvider>,
      )
    })

    expect(container.querySelector("dl")).toBeNull()
    expect(container.textContent).toContain("audit-writer")

    act(() => root.unmount())
    container.remove()
  })
})
