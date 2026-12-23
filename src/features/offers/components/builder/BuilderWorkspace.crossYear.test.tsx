// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ToastProvider } from "../../../../components/ui/ToastProvider"
import { I18nProvider } from "../../../../i18n/I18nProvider"
import { ApiError } from "../../../../lib/api/types"
import { PdfLanguageProvider } from "../../../../pdf/PdfLanguageProvider"
import { PrintProvider } from "../../../../pdf/PrintProvider"
import { createEmptyDraft } from "../../draft"
import type { BuilderCatalog } from "../../hooks/useBuilderCatalog"
import BuilderWorkspace from "./BuilderWorkspace"

let mockRole = "Sales"
const mockCreate = vi.fn()
const mockNextSequence = vi.fn()

vi.mock("../../../account/hooks/usePermissions", () => ({
  usePermissions: () => ({ can: () => true, role: mockRole }),
}))

vi.mock("../../api", () => ({
  offersApi: {
    create: (...args: unknown[]) => mockCreate(...args),
    setStatus: vi.fn(),
    nextSequence: (...args: unknown[]) => mockNextSequence(...args),
    calculate: () => new Promise(() => {}),
  },
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
if (!("ResizeObserver" in globalThis)) {
  globalThis.ResizeObserver = (class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver)
}
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {}
}

const catalog: BuilderCatalog = {
  customers: [
    {
      id: "c1",
      code: "C001",
      name: "Alpha Co",
      contactPerson: "Sam",
      email: "sam@example.com",
      phone: "123",
      address: "Cairo",
      city: "Cairo",
      paymentTermId: "pt1",
      offersCount: 0,
      totalValue: 0,
    },
  ],
  products: [],
  packageTypes: [
    {
      id: "pkg1",
      name: "Drum",
      nameAr: "برميل",
      defaultWeightKg: 200,
      sizesKg: [200],
    },
  ],
  paymentTerms: [{ id: "pt1", code: "CASH", label: "Cash", labelAr: "نقدي", days: 0 }],
  company: {
    name: "Technocom",
    nameAr: "تيكنوكوم",
    tagline: "",
    taglineAr: "",
    formCode: "TF-06-01",
    referencePrefix: "YL",
    address: "Cairo",
    phone: "123",
    email: "sales@technocom.org",
    logoWidthMm: 30,
    logoHeightMm: 10,
  },
  banks: [
    {
      id: "b1",
      bank: "CIB",
      branch: "Dokki",
      accountNumber: "123",
      swift: "CIBEEGCX",
      iban: "EG1",
      currency: "EGP",
    },
  ],
  sequence: 42,
  isFirstDocument: false,
}

function setDateValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value)
  input.dispatchEvent(new Event("input", { bubbles: true }))
  input.dispatchEvent(new Event("change", { bubbles: true }))
}

describe("BuilderWorkspace cross-year validation and banner", () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    mockRole = "Sales"
    mockCreate.mockReset()
    mockNextSequence.mockReset()
    mockNextSequence.mockResolvedValue({ sequence: 7, reference: "Loc/0007-2027/YL/JD", isFirstDocument: false })
    localStorage.clear()
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    localStorage.clear()
  })

  const renderWorkspace = async (initialDraft = createEmptyDraft({
    reference: "Loc/0042-2026/YL/JD",
    sequence: 42,
    sequenceYear: 2026,
    issueDate: "2026-12-20",
    customerId: "c1",
    paymentTermId: "pt1",
    bankAccountIds: ["b1"],
    lines: [
      {
        id: "l1",
        productId: "p1",
        materialName: "Resin",
        materialCode: "R1",
        category: "resin",
        uom: "kg",
        ratePerKg: 10,
        discountPercent: 0,
        packaging: [
          {
            id: "r1",
            packageTypeId: "pkg1",
            packageTypeName: "Drum",
            weightPerPackageKg: 200,
            packages: 1,
          },
        ],
      },
    ],
  })) => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <I18nProvider>
            <PdfLanguageProvider>
              <ToastProvider>
                <PrintProvider>
                  <BuilderWorkspace
                    catalog={catalog}
                    initialDraft={initialDraft}
                    version={1}
                    user={{ id: "u1", initials: "JD", fullName: "John Doe", email: "jd@example.com", role: mockRole as "Sales" | "Admin" }}
                  />
                </PrintProvider>
              </ToastProvider>
            </PdfLanguageProvider>
          </I18nProvider>
        </MemoryRouter>,
      )
    })
  }

  const buttonByText = (text: string) =>
    Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
      b.textContent?.includes(text),
    )

  it("blocks Next and Save as draft for non-Admin when a cross-year v1 conflict is active", async () => {
    mockRole = "Sales"
    await renderWorkspace()

    const dateInput = container.querySelector<HTMLInputElement>("#offer-date")!
    await act(async () => setDateValue(dateInput, "2027-01-05"))

    expect(container.querySelector("#offer-date-error")?.textContent).toContain("2027")

    await act(async () => {
      buttonByText("Next")!.click()
    })
    // Still on step 1 (basics): customer button remains visible
    expect(container.querySelector("#offer-customer")).not.toBeNull()

    await act(async () => {
      buttonByText("Save as draft")!.click()
    })
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it("clears the cross-year error banner when Admin confirms the override", async () => {
    mockRole = "Admin"
    mockCreate.mockRejectedValueOnce(new ApiError("Cross-year date not allowed", 400))
    await renderWorkspace(
      createEmptyDraft({
        reference: "Loc/0042-2026/YL/JD",
        sequence: 42,
        sequenceYear: 2026,
        issueDate: "2027-01-05",
        customerId: "c1",
        paymentTermId: "pt1",
        bankAccountIds: ["b1"],
        lines: [
          {
            id: "l1",
            productId: "p1",
            materialName: "Resin",
            materialCode: "R1",
            category: "resin",
            uom: "kg",
            ratePerKg: 10,
            discountPercent: 0,
            packaging: [
              {
                id: "r1",
                packageTypeId: "pkg1",
                packageTypeName: "Drum",
                weightPerPackageKg: 200,
                packages: 1,
              },
            ],
          },
        ],
      }),
    )

    await act(async () => {
      buttonByText("Save as draft")!.click()
    })
    expect(mockCreate).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain(
      "The issue date year (2027) does not match this draft numbering year",
    )

    const overrideBtn = buttonByText("Move draft to 2027")!
    expect(overrideBtn.disabled).toBe(false)
    await act(async () => {
      overrideBtn.click()
    })

    // Cross-year error banner and field error are cleared.
    expect(container.querySelector("#offer-date-error")).toBeNull()
    expect(container.textContent).not.toContain(
      "The issue date year (2027) does not match this draft numbering year",
    )
  })
})
