// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { describe, expect, it } from "vitest"

import { I18nProvider } from "../../../i18n/I18nProvider"

import StatusCard from "./StatusCard"
;(globalThis as {
  IS_REACT_ACT_ENVIRONMENT?: boolean
}).IS_REACT_ACT_ENVIRONMENT = true

describe("status card", () => {
  it("shows a badge for a status and no placeholder when there is none", () => {
    const container = document.createElement("div")
    document.body.appendChild(container)
    const root = createRoot(container)
    act(() => {
      root.render(
        <I18nProvider>
          <StatusCard title="Jobs" headline="2" status="Up" tone="accepted" />
        </I18nProvider>,
      )
    })

    expect(container.querySelector("header")?.textContent).toContain("Up")
    expect(container.querySelector('[aria-hidden="true"].bg-muted')).toBeNull()

    act(() => {
      root.render(
        <I18nProvider>
          <StatusCard title="Jobs" headline="2" />
        </I18nProvider>,
      )
    })

    expect(container.querySelector("header")?.textContent).toBe("Jobs")
    expect(container.querySelector('[aria-hidden="true"].bg-muted')).toBeNull()

    act(() => root.unmount())
    container.remove()
  })
})
