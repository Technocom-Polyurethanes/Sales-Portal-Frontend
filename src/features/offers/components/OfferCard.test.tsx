// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { I18nProvider } from "../../../i18n/I18nProvider"
import { LANGUAGE_STORAGE_KEY } from "../../../i18n/direction"
import { formatCurrency } from "../../../lib/formatters"
import { formatDateTime } from "../../../lib/formatters/date"
import { localeForLanguage } from "../../../lib/formatters/locale"
import type { ReviewStatus } from "../../reviews/types"
import type { OfferListItem } from "../types"
import OfferCard from "./OfferCard"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true

let container: HTMLDivElement | null = null
afterEach(() => {
  container?.remove()
  document.body.innerHTML = ""
  localStorage.removeItem(LANGUAGE_STORAGE_KEY)
  container = null
})

function render(
  offer: OfferListItem,
  handlers: { onOpen?: () => void; onDelete?: () => void } = {},
  language: "en" | "ar" = "en",
) {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
  container = document.createElement("div")
  document.body.append(container)
  act(() => {
    createRoot(container!).render(
      <I18nProvider>
        <OfferCard
          offer={offer}
          onOpen={handlers.onOpen ?? vi.fn()}
          onDelete={handlers.onDelete}
        />
      </I18nProvider>,
    )
  })
}

function byTestId(id: string): HTMLElement {
  const node = container!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
  if (!node) throw new Error(`Missing element: ${id}`)
  return node
}

const currentVersionDate = new Date(2026, 10, 18, 12, 21).toISOString()
const firstVersionDate = new Date(2026, 10, 17, 12, 5).toISOString()

const base = {
  id: "v2",
  reference: "Loc/0002-2026/YL/AA",
  version: 2,
  customerName: "Customer",
  customerNameAr: null,
  currency: "EGP",
  total: 100,
  status: "draft",
  reviewStatus: "NotSubmitted",
  createdByName: "Amgad Anwar",
  createdAt: currentVersionDate,
  rootCreatedAt: firstVersionDate,
  lastModifiedByName: "Yehia Lotfy",
  lastModifiedAt: currentVersionDate,
  updatedAt: currentVersionDate,
} as OfferListItem

describe("OfferCard", () => {
  it("renders every field of the approved anatomy", () => {
    render(base, { onDelete: vi.fn() })

    const customer = byTestId("customer-name")
    expect(customer.textContent).toBe("Customer")
    expect(customer.getAttribute("title")).toBe("Customer")
    expect(byTestId("status-chip").textContent).toContain("Draft")
    expect(byTestId("reference").textContent).toBe(base.reference)
    expect(byTestId("reference").getAttribute("dir")).toBe("ltr")
    expect(byTestId("version").textContent).toBe("Version 2")
    expect(byTestId("total").textContent).toBe(
      formatCurrency(100, "EGP", "en-US"),
    )
    expect(container!.textContent).toContain("Review")
    expect(byTestId("review-badge").textContent).toBe("Not submitted")
    expect(container!.textContent).toContain("Created by")
    expect(byTestId("created-by").textContent).toBe("Amgad Anwar")
    expect(byTestId("created-date").textContent).toBe("17/11/2026 12:05")
    expect(container!.textContent).toContain("Updated by")
    expect(byTestId("updated-by").textContent).toBe("Yehia Lotfy")
    expect(byTestId("updated-date").textContent).toBe("18/11/2026 12:21")

    const button = byTestId("delete-button")
    expect(button.tagName).toBe("BUTTON")
    expect(button.getAttribute("aria-label")).toBe(
      "Delete Loc/0002-2026/YL/AA",
    )
    expect(button.getAttribute("title")).toBe("Delete Loc/0002-2026/YL/AA")
    expect(button.className).toContain("h-11")
    expect(button.className).toContain("w-11")
  })

  it("shows Version 1", () => {
    render({ ...base, version: 1 })
    expect(byTestId("version").textContent).toBe("Version 1")
  })

  it.each<[ReviewStatus | "IssuedWithoutApproval", string, string]>([
    ["NotSubmitted", "Not submitted", "لم تُرسل"],
    ["PendingReview", "Pending", "قيد المراجعة"],
    ["ChangesRequested", "Changes requested", "مطلوب تعديلات"],
    ["Approved", "Approved", "تمت الموافقة"],
    ["Exempt", "Issued before review", "صدر قبل نظام المراجعة"],
    ["IssuedWithoutApproval", "Issued without approval", "صدر دون موافقة"],
  ])("shows the %s review badge label", (state, en, ar) => {
    const released = state === "IssuedWithoutApproval"
    const offer = {
      ...base,
      reviewStatus: released ? "NotSubmitted" : state,
      issuedWithoutApproval: released,
    } as OfferListItem

    render(offer)
    expect(byTestId("review-badge").textContent).toBe(en)
    expect(container!.textContent).toContain("Review")

    render(offer, {}, "ar")
    expect(byTestId("review-badge").textContent).toBe(ar)
    expect(container!.textContent).toContain("المراجعة")
  })

  it("includes reviewer name and date in the badge tooltip when present", () => {
    render({
      ...base,
      reviewStatus: "Approved",
      reviewedByName: "Yehia Lotfy",
      reviewedAt: firstVersionDate,
    })
    expect(byTestId("review-badge").getAttribute("title")).toBe(
      "Yehia Lotfy · 17/11/2026 12:05",
    )
  })

  it("prefers rootCreatedAt over createdAt and lastModifiedAt over updatedAt", () => {
    render({
      ...base,
      createdAt: currentVersionDate,
      rootCreatedAt: firstVersionDate,
      updatedAt: firstVersionDate,
      lastModifiedAt: currentVersionDate,
    })
    expect(byTestId("created-date").textContent).toBe("17/11/2026 12:05")
    expect(byTestId("updated-date").textContent).toBe("18/11/2026 12:21")
  })

  it("falls back to createdAt and updatedAt when the specific dates are absent", () => {
    render({ ...base, rootCreatedAt: undefined, lastModifiedAt: undefined })
    expect(byTestId("created-date").textContent).toBe("18/11/2026 12:21")
    expect(byTestId("updated-date").textContent).toBe("18/11/2026 12:21")
  })

  it("shows the empty customer, empty offer and unknown user wording", () => {
    render({
      ...base,
      customerName: "",
      total: 0,
      createdByName: null,
      lastModifiedByName: null,
      createdAt: "",
      rootCreatedAt: "",
      lastModifiedAt: undefined,
      updatedAt: "",
    })

    expect(byTestId("customer-name").textContent).toBe("No customer yet")
    expect(byTestId("customer-name").className).toContain("text-muted")
    expect(byTestId("total").textContent).toBe("No items yet")
    expect(byTestId("created-by").textContent).toBe("Unknown user")
    expect(byTestId("updated-by").textContent).toBe("Unknown user")
    expect(byTestId("created-date").textContent).toBe("—")
    expect(byTestId("updated-date").textContent).toBe("—")
  })

  it("does not render delete without the permission", () => {
    render(base)
    expect(container!.querySelector('[data-testid="delete-button"]')).toBeNull()
  })

  it("does not open the offer on delete click or keyboard activation", () => {
    const onOpen = vi.fn()
    const onDelete = vi.fn()
    const bubbled = vi.fn()
    render(base, { onOpen, onDelete })
    document.addEventListener("click", bubbled)

    const button = byTestId("delete-button") as HTMLButtonElement
    expect(button.type).toBe("button")
    act(() => button.click())

    expect(onDelete).toHaveBeenCalledTimes(1)
    expect(onDelete).toHaveBeenCalledWith(base)
    expect(onOpen).not.toHaveBeenCalled()
    expect(bubbled).not.toHaveBeenCalled()
    document.removeEventListener("click", bubbled)
  })

  it("opens the offer from anywhere on the card and from the reference button", () => {
    const onOpen = vi.fn()
    render(base, { onOpen })

    act(() => byTestId("customer-name").click())
    expect(onOpen).toHaveBeenCalledWith(base)

    onOpen.mockClear()
    const reference = byTestId("reference") as HTMLButtonElement
    expect(reference.tagName).toBe("BUTTON")
    act(() => reference.click())
    expect(onOpen).toHaveBeenCalledWith(base)
  })

  it("isolates reference, amounts and dates for RTL while keeping a mixed name intact", () => {
    render(
      {
        ...base,
        customerName: "شركة Technocom للكيماويات",
        version: 1,
      },
      {},
      "ar",
    )

    expect(container!.querySelector("article")?.getAttribute("dir")).toBe("rtl")
    expect(byTestId("customer-name").tagName).toBe("BDI")
    expect(byTestId("customer-name").getAttribute("dir")).toBeNull()
    expect(byTestId("reference").getAttribute("dir")).toBe("ltr")
    expect(byTestId("created-date").tagName).toBe("BDI")
    expect(byTestId("created-date").getAttribute("dir")).toBe("ltr")
    expect(byTestId("updated-date").tagName).toBe("BDI")
    expect(byTestId("updated-date").getAttribute("dir")).toBe("ltr")
    expect(byTestId("total").querySelector("bdi")).not.toBeNull()
    expect(byTestId("created-date").textContent).toBe(
      formatDateTime(firstVersionDate, localeForLanguage("ar")),
    )
  })
})
