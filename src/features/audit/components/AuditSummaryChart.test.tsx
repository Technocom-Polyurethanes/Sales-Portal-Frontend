// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { I18nProvider } from "../../../i18n/I18nProvider"

import AuditSummaryChart from "./AuditSummaryChart"
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true

function render(summary: Parameters<typeof AuditSummaryChart>[0]["summary"]) {
  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => {
    root.render(
      <I18nProvider>
        <AuditSummaryChart summary={summary} longRange />
      </I18nProvider>,
    )
  })
  return {
    titles: () =>
      [...container.querySelectorAll("span[title]")].map((item) =>
        item.getAttribute("title"),
      ),
    dispose: () => {
      act(() => root.unmount())
      container.remove()
    },
  }
}

describe("audit day chart", () => {
  afterEach(() => vi.useRealTimers())

  it("fills missing days with zero and labels days in local time", () => {
    const view = render({
      actions: 4,
      byDay: [1, 0, 3],
      byDayKeys: ["2026-11-27", "2026-11-29"],
    })

    expect(view.titles()).toEqual([
      "27/11/2026: 1",
      "28/11/2026: 0",
      "29/11/2026: 3",
    ])
    view.dispose()
  })

  it("labels a generated timeline from local dates, not UTC", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 29, 0, 30, 0))
    const view = render({ actions: 1, byDay: [1] })

    expect(view.titles()).toEqual(["29/11/2026: 1"])
    view.dispose()
  })
})
