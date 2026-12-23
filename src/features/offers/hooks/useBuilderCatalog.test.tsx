// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { clearCache } from "../../../lib/cache/queryCache"
import { useBuilderCatalog } from "./useBuilderCatalog"

const mockApiGet = vi.fn()
const mockNextSequence = vi.fn()

vi.mock("../../../lib/api/client", () => ({
  api: {
    get: (...args: unknown[]) => mockApiGet(...args),
  },
}))

vi.mock("../../customers/api", () => ({
  customersApi: { list: vi.fn().mockResolvedValue([]) },
}))

vi.mock("../../products/api", () => ({
  productsApi: { list: vi.fn().mockResolvedValue([]) },
}))

vi.mock("../../settings/api", () => ({
  settingsApi: {
    load: vi.fn().mockResolvedValue({
      packageTypes: [],
      paymentTerms: [],
      company: {},
      banks: [],
    }),
  },
}))

vi.mock("../api", () => ({
  offersApi: {
    nextSequence: (...args: unknown[]) => mockNextSequence(...args),
  },
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function CatalogHarness() {
  useBuilderCatalog()
  return null
}

describe("useBuilderCatalog local todayIso", () => {
  let root: Root
  let container: HTMLDivElement

  beforeEach(() => {
    clearCache()
    mockApiGet.mockReset()
    mockNextSequence.mockReset()
    mockNextSequence.mockResolvedValue({
      sequence: 1,
      reference: "Loc/0001-2027/YL/JD",
      isFirstDocument: false,
    })
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    clearCache()
    vi.restoreAllMocks()
  })

  it("passes local todayIso instead of UTC ISO date in the bootstrap path", async () => {
    vi.spyOn(Date.prototype, "toISOString").mockReturnValue("2026-12-31T22:30:00.000Z")
    vi.spyOn(Date.prototype, "getFullYear").mockReturnValue(2027)
    vi.spyOn(Date.prototype, "getMonth").mockReturnValue(0)
    vi.spyOn(Date.prototype, "getDate").mockReturnValue(1)

    mockApiGet.mockResolvedValueOnce({
      packageTypes: [],
      paymentTerms: [],
      companySettings: {},
      bankAccounts: [],
    })

    await act(async () => {
      root.render(<CatalogHarness />)
    })

    expect(mockNextSequence).toHaveBeenCalledWith("Loc", "2027-01-01")
  })

  it("passes local todayIso instead of UTC ISO date in the fallback path", async () => {
    vi.spyOn(Date.prototype, "toISOString").mockReturnValue("2026-12-31T22:30:00.000Z")
    vi.spyOn(Date.prototype, "getFullYear").mockReturnValue(2027)
    vi.spyOn(Date.prototype, "getMonth").mockReturnValue(0)
    vi.spyOn(Date.prototype, "getDate").mockReturnValue(1)

    mockApiGet.mockRejectedValue(new Error("bootstrap unavailable"))

    await act(async () => {
      root.render(<CatalogHarness />)
    })

    expect(mockNextSequence).toHaveBeenCalledWith("Loc", "2027-01-01")
  })
})
