// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { describe, expect, it } from "vitest"

import { I18nProvider } from "../../../i18n/I18nProvider"
import { appVersion } from "../../../lib/version"
import type { SystemStatus } from "../types"

import ApplicationCard from "./ApplicationCard"
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true

const base: SystemStatus = {
  status: "Healthy",
  checkedAt: "2026-11-29T10:00:00.000Z",
  version: appVersion,
  environment: "Production",
  uptimeSeconds: 3600,
  database: { status: "Up", latencyMs: 10 },
  live: {
    state: "connected",
    disabled: false,
    pollingFallback: false,
    changes: "connected",
    notifications: "connected",
  },
}

function render(status: SystemStatus) {
  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => {
    root.render(
      <I18nProvider>
        <ApplicationCard status={status} locale="en-US" />
      </I18nProvider>,
    )
  })
  const text = container.textContent ?? ""
  act(() => root.unmount())
  container.remove()
  return text
}

describe("application card", () => {
  it("always shows both versions without rendering a comparison", () => {
    const same = render({ ...base, apiVersion: appVersion })
    expect(same).toContain("API version")
    expect(same).toContain("Frontend version")
    expect(same.split(appVersion)).toHaveLength(3)
    expect(same).not.toContain("true")

    const different = render({ ...base, apiVersion: "9.9.9" })
    expect(different).toContain("Frontend version")
    expect(different).toContain(appVersion)
    expect(different).not.toContain("true")
  })
})
