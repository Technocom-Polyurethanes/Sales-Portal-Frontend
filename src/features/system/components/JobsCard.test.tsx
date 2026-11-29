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
})
