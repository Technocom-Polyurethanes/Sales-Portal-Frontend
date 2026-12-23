// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createEmptyDraft } from "../draft"
import type { OfferDraft } from "../types"
import { useOfferBuilder, type OfferBuilderController } from "./useOfferBuilder"

const nextSequence = vi.fn()
vi.mock("../api", () => ({
  offersApi: {
    nextSequence: (...args: unknown[]) => nextSequence(...args),
    calculate: () => new Promise(() => {}),
  },
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const user = { id: "u1", initials: "JD", fullName: "John Doe" }

function Harness({
  initialDraft,
  isRevision = false,
  sequenceEditable = false,
  handle,
}: {
  initialDraft: OfferDraft
  isRevision?: boolean
  sequenceEditable?: boolean
  handle: { current?: OfferBuilderController }
}) {
  handle.current = useOfferBuilder({
    initialDraft,
    sequence: 43,
    packageTypes: [],
    customers: [],
    user,
    persistence: {
      key: "test-slot",
      isRevision,
      sequenceEditable,
      customers: [],
      banks: [],
      paymentTerms: [],
    },
  })
  return null
}

describe("useOfferBuilder cross-year numbering", () => {
  let root: Root
  let container: HTMLDivElement
  let handle: { current?: OfferBuilderController }

  beforeEach(() => {
    nextSequence.mockReset()
    nextSequence.mockResolvedValue({ sequence: 1, reference: "", isFirstDocument: false })
    localStorage.clear()
    handle = {}
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    localStorage.clear()
  })

  it("refuses a cross-year date on an existing version-1 draft and lets Admin override with the server sequence", async () => {
    nextSequence.mockResolvedValueOnce({
      sequence: 7,
      reference: "Loc/0007-2027/YL/JD",
      isFirstDocument: false,
    })
    const existing = createEmptyDraft({
      reference: "Loc/0042-2026/YL/JD",
      sequence: 42,
      sequenceYear: 2026,
      issueDate: "2026-12-20",
    })
    await act(async () => {
      root.render(<Harness initialDraft={existing} handle={handle} />)
    })

    await act(async () => {
      handle.current!.setDraft({ issueDate: "2027-01-05" })
    })
    expect(handle.current!.crossYearConflict).toEqual({
      year: 2027,
      suggestedSequence: 7,
    })
    expect(handle.current!.draft.reference).toBe("Loc/0042-2026/YL/JD")
    expect(handle.current!.draft.sequenceYear).toBe(2026)

    // Guard against confirming before a valid sequence is loaded.
    await act(async () => {
      handle.current!.confirmCrossYearOverride(2027, 0)
    })
    expect(handle.current!.crossYearConflict?.year).toBe(2027)
    expect(handle.current!.draft.sequenceYear).toBe(2026)

    await act(async () => {
      handle.current!.confirmCrossYearOverride(2027)
    })
    expect(handle.current!.crossYearConflict).toBeNull()
    expect(handle.current!.draft.sequenceYear).toBe(2027)
    expect(handle.current!.draft.sequence).toBe(7)
    expect(handle.current!.draft.reference).toBe("Loc/0007-2027/YL/JD")
  })

  it("previews 0001 for a fresh draft dated in January 2027", async () => {
    nextSequence.mockResolvedValue({
      sequence: 1,
      reference: "Loc/0001-2027/YL/JD",
      isFirstDocument: false,
    })
    await act(async () => {
      root.render(<Harness initialDraft={createEmptyDraft()} handle={handle} />)
    })

    await act(async () => {
      handle.current!.setDraft({ issueDate: "2027-01-05" })
    })
    expect(nextSequence).toHaveBeenCalledWith("Loc", "2027-01-05")
    expect(handle.current!.draft.sequenceYear).toBe(2027)
    expect(handle.current!.draft.sequence).toBe(1)
    expect(handle.current!.draft.reference).toBe("Loc/0001-2027/YL/JD")
    expect(handle.current!.crossYearConflict).toBeNull()
  })

  it("refreshes the preview on mount for a draft dated in another year", async () => {
    const year = new Date().getFullYear() + 1
    await act(async () => {
      root.render(
        <Harness
          initialDraft={createEmptyDraft({ issueDate: `${year}-01-05` })}
          handle={handle}
        />,
      )
    })

    expect(nextSequence).toHaveBeenCalledWith("Loc", `${year}-01-05`)
    expect(handle.current!.draft.reference).toBe(`Loc/0001-${year}/YL/JD`)
  })

  it("keeps the chosen starting number when the year changes on a fresh install", async () => {
    await act(async () => {
      root.render(
        <Harness initialDraft={createEmptyDraft()} sequenceEditable handle={handle} />,
      )
    })

    await act(async () => {
      handle.current!.setDraft({ sequence: 3821 })
    })
    await act(async () => {
      handle.current!.setDraft({ issueDate: `${new Date().getFullYear() + 1}-01-05` })
    })
    expect(handle.current!.draft.sequence).toBe(3821)
  })

  it("keeps the reference unchanged on a revision dated in a later year", async () => {
    const source = createEmptyDraft({
      reference: "Loc/0042-2026/YL/JD",
      sequence: 42,
      sequenceYear: 2026,
      issueDate: "2026-12-20",
    })
    await act(async () => {
      root.render(<Harness initialDraft={source} isRevision handle={handle} />)
    })

    await act(async () => {
      handle.current!.setDraft({ issueDate: "2027-01-05" })
    })
    expect(handle.current!.draft.reference).toBe("Loc/0042-2026/YL/JD")
    expect(handle.current!.crossYearConflict).toBeNull()
    expect(nextSequence).not.toHaveBeenCalled()
  })

  it("still applies the new year's sequence when issueDate changes within that year while nextSequence is in-flight", async () => {
    let resolveNext!: (value: { sequence: number; reference: string; isFirstDocument: boolean }) => void
    nextSequence.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveNext = resolve
        }),
    )

    const currentYear = new Date().getFullYear()
    const nextYear = currentYear + 1
    await act(async () => {
      root.render(
        <Harness
          initialDraft={createEmptyDraft({ issueDate: `${currentYear}-12-20` })}
          handle={handle}
        />,
      )
    })

    await act(async () => {
      handle.current!.setDraft({ issueDate: `${nextYear}-01-05` })
    })
    expect(nextSequence).toHaveBeenCalledTimes(1)
    expect(nextSequence).toHaveBeenCalledWith("Loc", `${nextYear}-01-05`)

    // Edit day/month within the same target year before the request finishes.
    await act(async () => {
      handle.current!.setDraft({ issueDate: `${nextYear}-02-10` })
    })
    expect(nextSequence).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveNext({
        sequence: 1,
        reference: `Loc/0001-${nextYear}/YL/JD`,
        isFirstDocument: false,
      })
    })

    expect(handle.current!.draft.sequence).toBe(1)
    expect(handle.current!.draft.sequenceYear).toBe(nextYear)
    expect(handle.current!.draft.reference).toBe(`Loc/0001-${nextYear}/YL/JD`)
  })

  it("ignores a stale in-flight nextSequence response after switching back to the initial year", async () => {
    let resolveNext!: (value: { sequence: number; reference: string; isFirstDocument: boolean }) => void
    nextSequence.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveNext = resolve
        }),
    )

    const currentYear = new Date().getFullYear()
    const nextYear = currentYear + 1
    await act(async () => {
      root.render(
        <Harness
          initialDraft={createEmptyDraft({ issueDate: `${currentYear}-12-20` })}
          handle={handle}
        />,
      )
    })

    await act(async () => {
      handle.current!.setDraft({ issueDate: `${nextYear}-01-05` })
    })
    await act(async () => {
      handle.current!.setDraft({ issueDate: `${currentYear}-12-25` })
    })

    await act(async () => {
      resolveNext({
        sequence: 1,
        reference: `Loc/0001-${nextYear}/YL/JD`,
        isFirstDocument: false,
      })
    })

    expect(handle.current!.draft.sequence).toBe(43)
    expect(handle.current!.draft.sequenceYear).toBe(currentYear)
    expect(handle.current!.draft.reference).toBe(`Loc/0043-${currentYear}/YL/JD`)
  })

  it("initializes lastPreviewKey from local todayIso rather than UTC year", async () => {
    const isoSpy = vi.spyOn(Date.prototype, "toISOString").mockReturnValue("2026-12-31T22:30:00.000Z")
    const yearSpy = vi.spyOn(Date.prototype, "getFullYear").mockReturnValue(2027)
    const monthSpy = vi.spyOn(Date.prototype, "getMonth").mockReturnValue(0)
    const dateSpy = vi.spyOn(Date.prototype, "getDate").mockReturnValue(1)

    try {
      await act(async () => {
        root.render(<Harness initialDraft={createEmptyDraft()} handle={handle} />)
      })

      expect(handle.current!.draft.issueDate).toBe("2027-01-01")
      expect(handle.current!.draft.sequenceYear).toBe(2027)
      expect(nextSequence).not.toHaveBeenCalled()
    } finally {
      isoSpy.mockRestore()
      yearSpy.mockRestore()
      monthSpy.mockRestore()
      dateSpy.mockRestore()
    }
  })
})
