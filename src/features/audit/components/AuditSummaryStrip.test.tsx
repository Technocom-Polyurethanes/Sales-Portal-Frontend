// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { describe, expect, it } from "vitest"

import { I18nProvider } from "../../../i18n/I18nProvider"

import AuditSummaryStrip from "./AuditSummaryStrip"
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true

describe("audit summary strip", () => {
  it("shows a dash instead of zero or none while backend fields are absent", () => {
    const container = document.createElement("div")
    document.body.appendChild(container)
    const root = createRoot(container)
    act(() => {
      root.render(
        <I18nProvider>
          <AuditSummaryStrip
            summary={{}}
            longRange={false}
            onFilter={() => {}}
          />
        </I18nProvider>,
      )
    })

    const text = container.textContent ?? ""
    expect(text.match(/—/g)).toHaveLength(5)
    expect(text).not.toContain("None")
    expect(text).not.toContain("0")

    act(() => root.unmount())
    container.remove()
  })
})
