// @vitest-environment jsdom
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { getTransport, registerTransport } from "../../../lib/api/transport"
import { auditLogs } from "../../../mock/data/auditLogs"

import { createAuditHarness } from "./auditTestSetup"

describe("Activity log insights and interactions", () => {
  const h = createAuditHarness()

  beforeEach(() => h.reset())
  afterEach(async () => h.dispose())

  it("filters failures and sign-ins from the quick filters", async () => {
    await h.mount()
    await h.waitUntil(() => h.tableText().includes("Amgad Anwar"))

    await h.click(h.findButton(h.byText("Failures only")))
    await h.waitUntil(() => h.query().get("outcome") === "failure")
    await h.waitUntil(() => !h.tableText().includes("Amgad Anwar"))
    expect(h.tableText()).toContain("Sign-in failed")

    await h.click(h.findButton(h.byText("Sign-ins")))
    await h.waitUntil(() => h.query().get("category") === "auth")
    expect(document.body.textContent).toContain("Sign-ins")
  })

  it("resolves date presets into concrete from/to dates", async () => {
    await h.mount()
    await h.click(h.findButton(h.byText("7 days")))
    await h.waitUntil(() => h.query().get("preset") === "seven")

    // Relative presets are recomputed from the preset, never frozen in the URL.
    expect(h.query().has("from")).toBe(false)
    expect(h.query().has("to")).toBe(false)

    await h.click(h.findButton(h.byText("Custom")))
    await h.waitUntil(() => h.query().get("preset") === "custom")
    expect(
      document.querySelector('input[aria-label="From date"]'),
    ).not.toBeNull()
    expect(document.querySelector('input[aria-label="To date"]')).not.toBeNull()
  })

  it("groups rows under plain day headers without leaking the request path", async () => {
    await h.mount("/audit-logs?preset=seven")
    await h.waitUntil(() => h.tableText().includes("Changed offer status"))
    expect(
      document.querySelectorAll('th[scope="colgroup"]').length,
    ).toBeGreaterThan(1)
    expect(
      document.querySelector('th[scope="colgroup"]')?.className,
    ).not.toContain("sticky")
    expect(h.tableText()).toContain("Today")

    const cellText = [...document.querySelectorAll("tbody td")]
      .filter((cell) => cell.querySelector('[role="region"]') === null)
      .map((cell) => cell.textContent)
      .join("")
    expect(cellText).not.toContain("/api/offers/offer-42/status")
    expect(
      document.getElementById("audit-details-log-6")?.textContent,
    ).toContain("/api/offers/offer-42/status")
  })

  it("expands from a real button with details and copy actions", async () => {
    await h.mount()
    await h.waitUntil(() => h.tableText().includes("Changed offer status"))
    const toggle = h.findButton(
      (button) =>
        button
          .getAttribute("aria-label")
          ?.startsWith("Details: Changed offer status to issued") === true,
    )
    expect(toggle.tagName).toBe("BUTTON")
    expect(toggle.getAttribute("aria-expanded")).toBe("false")
    expect(toggle.getAttribute("aria-controls")).toBe("audit-details-log-6")

    await h.click(toggle)
    await h.waitUntil(
      () =>
        document
          .getElementById("audit-details-log-6")
          ?.className.includes("activity-expand-open") === true,
    )
    expect(toggle.getAttribute("aria-expanded")).toBe("true")
    const details = document.getElementById("audit-details-log-6")
    expect(details?.textContent).toContain("Chrome on Windows")
    expect(details?.textContent).toContain("42 ms")
    expect(details?.textContent).toContain("draft")

    await h.click(
      h.findButton(
        (button) => button.getAttribute("aria-label") === "Copy IP address",
      ),
    )
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("127.0.0.1")

    await h.click(
      h.findButton(
        (button) => button.getAttribute("aria-label") === "Copy Request",
      ),
    )
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      "/api/offers/offer-42/status",
    )

    await h.click(toggle)
    await h.waitUntil(() => toggle.getAttribute("aria-expanded") === "false")
  })

  it("uses real table columns and one uniquely named toggle per row", async () => {
    await h.mount()
    await h.waitUntil(() => h.tableText().includes("Changed offer status"))

    const headings = [...document.querySelectorAll("thead th")].map(
      (cell) => cell.textContent,
    )
    expect(headings).toEqual([
      "When",
      "User",
      "Activity",
      "Outcome",
      "Details",
    ])
    expect(document.querySelector("thead th[colspan]")).toBeNull()

    const description = [...document.querySelectorAll("tbody td")].find(
      (cell) => cell.textContent?.includes("Changed offer status to issued"),
    )
    expect(description?.className).toContain("wrap-anywhere")
    expect(description?.className).not.toContain("line-clamp")

    const toggles = [
      ...document.querySelectorAll('table button[aria-controls^="audit-details-"]'),
    ]
    expect(toggles.length).toBeGreaterThan(1)
    const names = toggles.map((item) => item.getAttribute("aria-label"))
    expect(new Set(names).size).toBe(names.length)
    expect(names.every((name) => name?.includes("Details:"))).toBe(true)
  })

  it("renders anonymous sign-in failures with an attempted username", async () => {
    await h.mount()
    await h.waitUntil(() => h.tableText().includes("Sign-in failed"))
    expect(h.tableText()).toContain("Sign-in failed")
    expect(h.tableText()).toContain("unknown@technocom.example")
  })

  it("lays out a failed actor like a success actor", async () => {
    await h.mount()
    await h.waitUntil(() => h.tableText().includes("unknown@technocom.example"))

    const actor = [...document.querySelectorAll("tbody td")].find((cell) =>
      cell.textContent?.includes("Sign-in failed · @unknown@technocom.example"),
    )
    const avatar = actor?.querySelector('[aria-hidden="true"]')

    expect(avatar?.textContent).toBe("U")
    expect(avatar?.className).toContain("bg-primary-soft")
  })

  it("shows the attempted username on a legacy anonymous sign-in row", async () => {
    const row = {
      ...auditLogs[3],
      id: "legacy-login",
      action: "auth.login",
      outcome: "success",
      statusCode: 200,
      description: "Signed in",
      actorUserId: null,
      actorUsername: "ada",
      actorFullName: "Anonymous",
      actorRole: "Admin",
    }
    auditLogs.push(row)
    try {
      await h.mount()
      await h.waitUntil(() => h.tableText().includes("ada"))
      expect(h.tableText()).toContain("ada")
      expect(h.tableText()).not.toContain("Anonymous")
    } finally {
      auditLogs.splice(auditLogs.indexOf(row), 1)
    }
  })

  it("shows the signed-in admin when a failed row has no attempted username", async () => {
    const row = {
      ...auditLogs[3],
      id: "failed-by-admin",
      actorUsername: "",
      actorFullName: "Admin Tester",
      actorRole: "Admin",
    }
    auditLogs.push(row)
    try {
      await h.mount()
      await h.waitUntil(() => h.tableText().includes("Admin Tester"))
      expect(h.tableText()).toContain("Admin Tester")
      expect(h.tableText()).not.toContain("Unknown user")
    } finally {
      auditLogs.splice(auditLogs.indexOf(row), 1)
    }
  })

  it("marks a failed row only with a red start border", async () => {
    await h.mount()
    await h.waitUntil(() => h.tableText().includes("Sign-in failed"))

    const row = [...document.querySelectorAll("tbody tr")].find((item) =>
      item.textContent?.includes("Sign-in failed"),
    )

    expect(row?.className).not.toContain("bg-danger")
    expect(row?.querySelector("td")?.className).toContain("border-s-danger")
  })

  it("exports CSV with the current filters and starts a download", async () => {
    await h.mount()
    await h.waitUntil(() => h.tableText().includes("Changed offer status"))
    await h.change(() => h.setSelect("Action", "customer.created"))
    await h.waitUntil(() => h.query().get("action") === "customer.created")

    const createObjectUrl = vi.fn((_blob: Blob) => "blob:audit")
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: createObjectUrl,
    })
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    })
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {})

    await h.click(h.findButton(h.byText("Export CSV")))
    await h.waitUntil(() => createObjectUrl.mock.calls.length > 0)

    const blob = createObjectUrl.mock.calls[0][0] as Blob
    expect(blob.type).toContain("text/csv")
    expect(await blob.text()).toContain("customer.created")
    expect(anchorClick).toHaveBeenCalled()
    expect(document.querySelector("a[download]")).toBeNull()
  })

  it("keeps a removable record chip when the backend has no entity id", async () => {
    await h.mount(
      "/audit-logs?entityType=Offer&search=Loc%2F0042-2026%2FYL%2FAA",
    )
    await h.waitUntil(() =>
      h.buttons().some(
        (button) => button.textContent?.includes("Record:") === true,
      ),
    )
    expect(h.query().has("entityId")).toBe(false)

    const chip = h.findButton(
      (button) => button.textContent?.includes("Record:") === true,
    )
    await h.click(chip)
    await h.waitUntil(() => h.query().has("entityType") === false)
    expect(h.query().has("search")).toBe(false)
  })

  it("debounces list and summary requests while typing a search", async () => {
    await h.mount()
    await h.waitUntil(() => h.tableText().includes("Changed offer status"))

    const original = getTransport()
    const auditPaths: string[] = []
    registerTransport((path, options) => {
      if (path === "/audit-logs" || path === "/audit-logs/summary") {
        auditPaths.push(path)
      }
      return original(path, options)
    })
    const count = () => auditPaths.length
    vi.useFakeTimers()

    try {
      const input = document.querySelector(
        'input[aria-label="Search description, entity or username"]',
      ) as HTMLInputElement
      const baseline = count()
      const setValue = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!
      for (const value of ["o", "of", "off", "offers"]) {
        await h.change(() => {
          setValue.call(input, value)
          input.dispatchEvent(new Event("input", { bubbles: true }))
        })
      }

      expect(input.value).toBe("offers")
      expect(count()).toBe(baseline)

      await act(async () => {
        await vi.advanceTimersByTimeAsync(300)
      })
      expect([...new Set(auditPaths.slice(baseline))].sort()).toEqual([
        "/audit-logs",
        "/audit-logs/summary",
      ])
      expect(count()).toBe(baseline + 2)
    } finally {
      vi.useRealTimers()
      registerTransport(original)
    }
  })

  it("disables export with a tooltip when nothing matches", async () => {
    await h.mount("/audit-logs?search=no-such-event")
    await h.waitUntil(
      () =>
        document.body.textContent?.includes(
          "No activity matches these filters",
        ) === true,
    )
    const exportButton = h.findButton(h.byText("Export CSV"))
    expect(exportButton.disabled).toBe(true)
    expect(exportButton.title).toBe("Nothing to export for these filters")
  })
})
