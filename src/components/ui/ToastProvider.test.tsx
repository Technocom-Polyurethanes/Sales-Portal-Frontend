// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const sileo = vi.hoisted(() => ({
  success: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}))
const toasterProps = vi.hoisted(() => ({
  value: {} as Record<string, unknown>,
}))

vi.mock("sileo", () => ({
  sileo,
  Toaster: (props: Record<string, unknown>) => {
    toasterProps.value = props
    return null
  },
}))

import { I18nProvider } from "../../i18n/I18nProvider"

import { ToastProvider, useToast } from "./ToastProvider"
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true

describe("ToastProvider", () => {
  let root: ReturnType<typeof createRoot> | undefined
  let notify: ReturnType<typeof useToast>["notify"] = () => {}

  beforeEach(() => {
    localStorage.clear()
    toasterProps.value = {}
    sileo.success.mockClear()
    sileo.info.mockClear()
    sileo.warning.mockClear()
    sileo.error.mockClear()
  })

  afterEach(() => {
    if (root) act(() => root?.unmount())
    root = undefined
    document.documentElement.removeAttribute("dir")
  })

  function mount() {
    const container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
    const Probe = () => {
      notify = useToast().notify
      return null
    }
    act(() => {
      root?.render(
        <I18nProvider>
          <ToastProvider>
            <Probe />
          </ToastProvider>
        </I18nProvider>,
      )
    })
    return container
  }

  it("uses dark toasts and keeps expandable details open for the full duration", () => {
    mount()
    act(() =>
      notify(
        "Saved",
        "success",
        "Offer saved",
        undefined,
        "User: Amgad\nTime: 2 min ago",
      ),
    )

    expect(sileo.success).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Saved",
        description: "Offer saved\nUser: Amgad\nTime: 2 min ago",
        duration: 9000,
        autopilot: { expand: 0, collapse: 9000 },
      }),
    )
    expect(toasterProps.value).toMatchObject({
      position: "bottom-right",
      theme: "light",
    })
  })

  it("forwards the action to the toast button", () => {
    mount()
    const onClick = vi.fn()
    act(() =>
      notify("Offer issued", "info", undefined, { label: "View offer", onClick }),
    )

    expect(sileo.info).toHaveBeenCalledWith(
      expect.objectContaining({
        button: { title: "View offer", onClick },
      }),
    )
  })

  it("mirrors the toast position in Arabic", () => {
    localStorage.setItem("technocom.app-language", "ar")
    mount()

    expect(document.documentElement.dir).toBe("rtl")
    expect(toasterProps.value).toMatchObject({ position: "bottom-left" })
  })
})
