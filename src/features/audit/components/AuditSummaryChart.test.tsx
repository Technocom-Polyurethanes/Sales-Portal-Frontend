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
    text: () => container.textContent ?? "",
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

  it("names the range instead of drawing an empty chart", () => {
    const view = render({
      actions: 0,
      byDay: [0, 0, 0],
      byDayKeys: ["2026-11-27", "2026-11-28", "2026-11-29"],
    })

    expect(view.text()).toContain("No activity in this range")
    expect(view.titles()).toHaveLength(0)
    view.dispose()
  })

  it("shows the first and last day under the bars", () => {
    const view = render({
      actions: 4,
      byDay: [1, 0, 3],
      byDayKeys: ["2026-11-27", "2026-11-29"],
    })

    expect(view.text()).toContain("27/11/2026")
    expect(view.text()).toContain("29/11/2026")
    view.dispose()
  })
})
