// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { I18nProvider } from "../../../../i18n/I18nProvider"
import { createEmptyDraft } from "../../draft"
import StepBasics from "./StepBasics"

let mockRole: string | undefined = "Sales"
vi.mock("../../../account/hooks/usePermissions", () => ({
  usePermissions: () => ({ can: () => true, role: mockRole }),
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement | null = null
afterEach(() => {
  container?.remove()
  document.body.innerHTML = ""
  container = null
})

function mount(showSequence: boolean) {
  container = document.createElement("div")
  document.body.append(container)
  const draft = {
    ...createEmptyDraft(),
    sequence: 3090,
    reference: "Loc/3090/YL/JD",
  }
  act(() => {
    createRoot(container!).render(
      <I18nProvider>
        <StepBasics
          draft={draft}
          customers={[]}
          dueDate=""
          onChange={vi.fn()}
          nextSequence={3090}
          showSequence={showSequence}
        />
      </I18nProvider>,
    )
  })
}

describe("StepBasics reference", () => {
  it("shows the sequence input for the first offer", () => {
    mount(true)
    expect(document.getElementById("offer-sequence")).not.toBeNull()
  })

  it("hides the sequence input once an offer exists", () => {
    mount(false)
    expect(document.getElementById("offer-sequence")).toBeNull()
  })

  it("has no reference field at all, the reference is automatic", () => {
    mount(false)
    expect(document.getElementById("offer-reference")).toBeNull()
    expect(document.querySelector('[data-testid="offer-reference"]')).toBeNull()
    expect(document.body.textContent).not.toContain("Loc/3090/YL/JD")
  })

  it("puts the customer and the offer type side by side in one two-column row", () => {
    mount(false)
    const customer = document.getElementById("offer-customer")!
    const offerType = document.getElementById("offer-type")!
    const row = customer.closest(".grid")!
    expect(row.className).toContain("sm:grid-cols-2")
    expect(row.contains(offerType)).toBe(true)
    // Neither one spans the full width any more.
    expect(customer.closest(".sm\\:col-span-2")).toBeNull()
    expect(offerType.closest(".sm\\:col-span-2")).toBeNull()
  })

  it("shows the message of an invalid field and links it to the control", () => {
    container = document.createElement("div")
    document.body.append(container)
    act(() => {
      createRoot(container!).render(
        <I18nProvider>
          <StepBasics
            draft={createEmptyDraft()}
            customers={[]}
            dueDate=""
            onChange={vi.fn()}
            errors={{ "offer-customer": "Choose a customer to continue." }}
          />
        </I18nProvider>,
      )
    })
    const message = document.getElementById("offer-customer-error")
    expect(message?.textContent).toBe("Choose a customer to continue.")
    expect(
      document.getElementById("offer-customer")?.getAttribute("aria-describedby"),
    ).toBe("offer-customer-error")
    expect(
      document.getElementById("offer-customer")?.getAttribute("data-invalid"),
    ).toBe("true")
  })

  it("shows cross-year error on the date field and an Admin override displaying the server's next free number", () => {
    mockRole = "Admin"
    container = document.createElement("div")
    document.body.append(container)
    const onConfirm = vi.fn()
    act(() => {
      createRoot(container!).render(
        <I18nProvider>
          <StepBasics
            draft={{ ...createEmptyDraft(), issueDate: "2027-01-05", sequenceYear: 2026 }}
            customers={[]}
            dueDate=""
            onChange={vi.fn()}
            crossYearConflict={{ year: 2027, suggestedSequence: 7 }}
            onConfirmCrossYearOverride={onConfirm}
          />
        </I18nProvider>,
      )
    })
    const dateError = document.getElementById("offer-date-error")
    expect(dateError?.textContent).toContain("2027")
    expect(document.getElementById("offer-date")?.getAttribute("aria-invalid")).toBe("true")
    expect(document.getElementById("offer-date")?.getAttribute("aria-describedby")).toBe("offer-date-error")
    expect(document.getElementById("offer-cross-year-sequence")).toBeNull()
    expect(container!.textContent).toContain("0007")
    const btn = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Move draft to 2027"),
    )
    expect(btn).not.toBeUndefined()
    expect(btn!.disabled).toBe(false)
    act(() => {
      btn!.click()
    })
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onConfirm).toHaveBeenCalledWith(2027, 7)
  })

  it("disables the Admin cross-year confirm button while the next free number is loading", () => {
    mockRole = "Admin"
    container = document.createElement("div")
    document.body.append(container)
    const onConfirm = vi.fn()
    act(() => {
      createRoot(container!).render(
        <I18nProvider>
          <StepBasics
            draft={{ ...createEmptyDraft(), issueDate: "2027-01-05", sequenceYear: 2026 }}
            customers={[]}
            dueDate=""
            onChange={vi.fn()}
            crossYearConflict={{ year: 2027, suggestedSequence: 0 }}
            onConfirmCrossYearOverride={onConfirm}
          />
        </I18nProvider>,
      )
    })
    const btn = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Move draft to 2027"),
    )
    expect(btn).not.toBeUndefined()
    expect(btn!.disabled).toBe(true)
    expect(btn!.getAttribute("aria-disabled")).toBe("true")
    expect(container!.textContent).toContain("Checking next free number in 2027")
    act(() => {
      btn!.click()
    })
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it("shows cross-year error but no override action for non-admin", () => {
    mockRole = "Sales"
    container = document.createElement("div")
    document.body.append(container)
    act(() => {
      createRoot(container!).render(
        <I18nProvider>
          <StepBasics
            draft={{ ...createEmptyDraft(), issueDate: "2027-01-05", sequenceYear: 2026 }}
            customers={[]}
            dueDate=""
            onChange={vi.fn()}
            crossYearConflict={{ year: 2027, suggestedSequence: 7 }}
            onConfirmCrossYearOverride={vi.fn()}
          />
        </I18nProvider>,
      )
    })
    expect(document.getElementById("offer-date-error")?.textContent).toContain("2027")
    expect(document.getElementById("offer-cross-year-sequence")).toBeNull()
    const btn = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Move draft to 2027"),
    )
    expect(btn).toBeUndefined()
  })
})
