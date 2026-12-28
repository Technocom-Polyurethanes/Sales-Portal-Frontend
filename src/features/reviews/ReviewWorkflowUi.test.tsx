// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import "@/mock"
import App from "../../app/App"
import { clearCache, invalidate } from "../../lib/cache/queryCache"
import { live } from "../../lib/live"
import { cacheTagsFor, type LiveTopic } from "../../lib/live/topics"
import { db } from "../../mock/db"
import { offers as initialOffers } from "../../mock/data/offers"

if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}
if (!("ResizeObserver" in globalThis)) {
  globalThis.ResizeObserver = (class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver)
}

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const pause = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })

describe("Offer review card and live unlock", () => {
  let container: HTMLDivElement
  let root: Root | undefined
  let subscriptions: Array<{
    topics: readonly LiveTopic[]
    listener: (topics: LiveTopic[]) => void
  }>

  const emitLive = async (topics: LiveTopic[]) => {
    const tags = cacheTagsFor(topics)
    if (tags.length > 0) invalidate(...tags)
    await act(async () => {
      for (const sub of [...subscriptions]) {
        const matching = topics.filter((topic) => sub.topics.includes(topic))
        if (matching.length > 0) sub.listener(matching)
      }
    })
  }

  const openOffer = async (offerId: string, userId: string) => {
    if (root) {
      await act(async () => root?.unmount())
    }
    db.session.userId = userId
    window.history.pushState({}, "", `/offers/${offerId}`)
    root = createRoot(container)
    await act(async () => {
      root!.render(<App />)
    })
    await pause(160)
    for (let i = 0; i < 40; i += 1) {
      if (!container.querySelector('[aria-busy="true"]')) break
      await pause(80)
    }
    await pause(50)
  }

  const buttonByText = (label: string) =>
    Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(
      (btn) => btn.textContent?.trim() === label,
    )

  beforeEach(() => {
    clearCache()
    subscriptions = []
    vi.stubGlobal("print", vi.fn())
    vi.spyOn(live, "subscribe").mockImplementation((topics, listener) => {
      const entry = { topics, listener }
      subscriptions.push(entry)
      return () => {
        subscriptions = subscriptions.filter((item) => item !== entry)
      }
    })
    db.offers = structuredClone(initialOffers)
    db.documentReviews = []
    localStorage.setItem("technocom.session", "active")
    localStorage.setItem("sales_portal_jwt", "test-token")
    container = document.createElement("div")
    document.body.appendChild(container)
  })

  afterEach(async () => {
    await act(async () => root?.unmount())
    container.remove()
    document.getElementById("print-root")?.remove()
    localStorage.clear()
    window.history.pushState({}, "", "/")
    db.session.userId = "acct-admin"
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("shows locked print text for unapproved drafts and unlocks live when approved", async () => {
    const draft = db.offers[1]
    await openOffer(draft.id, "acct-sales")

    const printBtn = buttonByText("Print")
    expect(printBtn?.disabled).toBe(true)
    expect(container.textContent).toContain("Awaiting review before printing")

    const submitBtn = buttonByText("Submit for review")
    expect(submitBtn).toBeDefined()
    await act(async () => {
      submitBtn!.click()
    })
    await pause(250)

    expect(container.textContent).toContain("Awaiting review")
    expect(buttonByText("Print")?.disabled).toBe(true)

    // Simulate approval occurring in another browser and arriving via live SSE "reviews" topic.
    draft.reviewStatus = "Approved"
    draft.reviewedByName = "Reviewer"
    draft.reviewedAt = new Date().toISOString()
    await emitLive(["reviews"])
    await pause(250)

    expect(container.textContent).toContain("Approved")
    expect(buttonByText("Print")?.disabled).toBe(false)
    expect(container.textContent).not.toContain("Awaiting review before printing")
  })

  it("shows preview watermark when unapproved, gates print by role, and clears #print-root on navigation", async () => {
    const draft = db.offers[1]
    await openOffer(draft.id, "acct-sales")

    const watermark = container.querySelector(".offer-preview .doc-watermark")
    expect(watermark?.textContent).toBe("PREVIEW — NOT APPROVED FOR ISSUE")
    expect(document.querySelector("#print-root .doc-watermark")).toBeNull()
    expect(window.print).not.toHaveBeenCalled()

    await openOffer(draft.id, "acct-admin")
    const adminPrint = buttonByText("Print")
    expect(adminPrint?.disabled).toBe(false)
    await act(async () => {
      adminPrint!.click()
    })
    await pause(200)

    expect(window.print).toHaveBeenCalledTimes(1)
    const printRoot = document.getElementById("print-root")
    expect(printRoot?.querySelector(".offer-document")).not.toBeNull()
    expect(printRoot?.querySelector(".doc-watermark")).toBeNull()

    await act(async () => {
      window.dispatchEvent(new Event("afterprint"))
    })
    expect(printRoot?.querySelector(".offer-document")).toBeNull()

    // Trigger another print, then navigate via back link / popstate to confirm cleanup.
    await act(async () => {
      adminPrint!.click()
    })
    await pause(150)
    expect(printRoot?.querySelector(".offer-document")).not.toBeNull()

    const backLink = container.querySelector<HTMLAnchorElement>('a[href="/offers"]')
    await act(async () => {
      backLink?.click()
    })
    await pause(150)
    expect(printRoot?.querySelector(".offer-document")).toBeNull()
  })
})
