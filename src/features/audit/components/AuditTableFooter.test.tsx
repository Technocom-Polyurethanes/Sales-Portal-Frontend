// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { describe, expect, it, vi } from "vitest"

import { I18nProvider } from "../../../i18n/I18nProvider"

import AuditTableFooter from "./AuditTableFooter"
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true

describe("audit table footer", () => {
  it("names the current page and moves between pages", () => {
    const container = document.createElement("div")
    document.body.appendChild(container)
    const root = createRoot(container)
    const onPageChange = vi.fn()
    act(() => {
      root.render(
        <I18nProvider>
          <AuditTableFooter
            page={2}
            pageSize={10}
            totalCount={48}
            totalPages={5}
            onPageChange={onPageChange}
            onPageSizeChange={() => {}}
          />
        </I18nProvider>,
      )
    })

    expect(container.textContent).toContain("Page 2 of 5")
    expect(container.querySelector('[aria-current="page"]')).toBeNull()

    const next = [...container.querySelectorAll("button")].find(
      (button) => button.textContent === "Next",
    )
    act(() => next?.click())
    expect(onPageChange).toHaveBeenCalledWith(3)

    act(() => root.unmount())
    container.remove()
  })
})
