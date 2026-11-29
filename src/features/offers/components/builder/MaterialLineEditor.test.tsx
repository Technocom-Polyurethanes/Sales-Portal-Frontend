// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { I18nProvider } from "../../../../i18n/I18nProvider"
import { LANGUAGE_STORAGE_KEY } from "../../../../i18n/direction"
import MaterialLineEditor from "./MaterialLineEditor"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement | null = null

afterEach(() => {
  container?.remove()
  document.body.innerHTML = ""
  localStorage.removeItem(LANGUAGE_STORAGE_KEY)
  container = null
})

function render(uom: string = "ton") {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, "en")
  container = document.createElement("div")
  document.body.append(container)

  const onChange = vi.fn()
  const line = {
    id: "line-1",
    productId: "prod-1",
    materialName: "Resin",
    materialCode: "RES-1",
    category: "Resin",
    uom,
    ratePerKg: 100000,
    discountPercent: 0,
    packaging: [
      {
        id: "row-1",
        packageTypeId: "drum",
        weightPerPackageKg: 210,
        packages: 19,
      },
    ],
  }
  const calculation = {
    id: line.id,
    uom,
    quantityKg: 3990,
    packages: 19,
    quantity: 3.99,
    amount: 399000,
    breakdown: [],
  }

  act(() => {
    createRoot(container!).render(
      <I18nProvider>
        <MaterialLineEditor
          line={line as any}
          calculation={calculation as any}
          packageTypes={[]}
          onChange={onChange}
          onRemove={vi.fn()}
          onPackaging={{
            change: vi.fn(),
            add: vi.fn(),
            remove: vi.fn(),
          }}
        />
      </I18nProvider>,
    )
  })

  return { onChange }
}

describe("MaterialLineEditor", () => {
  it("offers kg, ton and units and names the price after the selected unit", () => {
    render()
    const select = container!.querySelector("select")!

    expect(Array.from(select.options).map((option) => option.textContent)).toEqual([
      "kg",
      "ton",
      "units",
    ])
    expect(select.value).toBe("ton")
    expect(container!.querySelector("label[for='rate-line-1']")?.textContent).toContain(
      "Price per ton",
    )
  })

  it("shows the billed quantity beside the physical weight", () => {
    render()
    const text = container!.textContent ?? ""

    expect(text).toContain("Billed quantity")
    expect(text).toContain("3.99")
    expect(text).toContain("ton")
    expect(text).toContain("3,990.00")
    expect(text).toContain("kg")
  })

  it("reports a unit change through onChange", () => {
    const { onChange } = render()
    const select = container!.querySelector("select")!

    act(() => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(
        select,
        "unit",
      )
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })

    expect(onChange).toHaveBeenCalledWith({ uom: "unit" })
  })
})
