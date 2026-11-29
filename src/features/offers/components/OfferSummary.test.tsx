// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it } from "vitest"

import { I18nProvider } from "../../../i18n/I18nProvider"
import { LANGUAGE_STORAGE_KEY } from "../../../i18n/direction"
import { buildOffer, packaging } from "../../../mock/data/offerFactory"
import OfferSummary from "./OfferSummary"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement | null = null

afterEach(() => {
  container?.remove()
  document.body.innerHTML = ""
  localStorage.removeItem(LANGUAGE_STORAGE_KEY)
  container = null
})

describe("OfferSummary", () => {
  it("shows the billed quantity and keeps the physical weight in kilograms", () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, "en")
    const offer = buildOffer({
      sequence: 4002,
      customerIndex: 0,
      issueDate: "2026-11-29",
      status: "issued",
      version: 1,
      lines: [
        {
          productId: "prod-1",
          uom: "ton" as any,
          ratePerKg: 100000,
          packaging: [packaging("drum", "Drum", 210, 19)],
        },
      ],
    })

    container = document.createElement("div")
    document.body.append(container)
    act(() => {
      createRoot(container!).render(
        <I18nProvider>
          <OfferSummary offer={offer} />
        </I18nProvider>,
      )
    })

    const text = container.textContent ?? ""
    expect(text).toContain("3.99 ton")
    expect(text).toContain("3,990.00 kg")
    expect(text).toContain("399,000.00")
  })
})
