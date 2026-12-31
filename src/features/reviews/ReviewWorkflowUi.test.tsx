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
import { invalidateOfferReviewOnEdit } from "../../mock/reviews"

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

const waitForText = async (target: () => string | null, expected: string) => {
  for (let i = 0; i < 30; i += 1) {
    if (target()?.includes(expected)) return
    await pause(60)
  }
}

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
    await waitForText(() => container.textContent, "Pending")
    expect(container.textContent).toContain("Pending")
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

  it("gates print by role and clears #print-root after printing and on navigation", async () => {
    const draft = db.offers[1]
    await openOffer(draft.id, "acct-sales")

    expect(buttonByText("Print")?.disabled).toBe(true)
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

  it("lets Admin release an offer so Sales can print, and relocks Sales print after a content edit", async () => {
    const draft = db.offers[1]
    await openOffer(draft.id, "acct-admin")

    await act(async () => {
      buttonByText("Release without review")?.click()
    })
    await pause(80)

    const reasonBox = document.getElementById("override-reason") as HTMLTextAreaElement
    expect(reasonBox).not.toBeNull()
    await act(async () => {
      reasonBox.value = "Urgent client meeting"
      reasonBox.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await act(async () => {
      buttonByText("Release for printing")?.click()
    })
    await waitForText(() => container.textContent, "Issued without approval")

    expect(draft.releasedAt).toBeTruthy()
    expect(container.textContent).toContain("Issued without approval")

    // Sales can now print the released draft.
    await openOffer(draft.id, "acct-sales")
    const salesPrint = buttonByText("Print")
    expect(salesPrint?.disabled).toBe(false)
    await act(async () => {
      salesPrint!.click()
    })
    await pause(200)
    expect(window.print).toHaveBeenCalledTimes(1)
    await act(async () => {
      window.dispatchEvent(new Event("afterprint"))
    })

    // Editing the content invalidates the release and relocks Sales printing live.
    invalidateOfferReviewOnEdit(draft)
    await emitLive(["offers", "reviews"])
    await waitForText(() => container.textContent, "Awaiting review before printing")

    expect(buttonByText("Print")?.disabled).toBe(true)
    expect(container.textContent).toContain("Awaiting review before printing")
  })

  it("prompts Admin to override issue-without-approval and self-approval locks", async () => {
    const draft = db.offers[1]
    await openOffer(draft.id, "acct-admin")

    await act(async () => {
      buttonByText("Change status")?.click()
    })
    await pause(80)
    await act(async () => {
      buttonByText("Issued")?.click()
    })
    await waitForText(() => document.body.textContent, "Override status lock")

    expect(document.body.textContent).toContain("Override status lock")
    await act(async () => {
      buttonByText("Confirm override")?.click()
    })
    await waitForText(() => container.textContent, "Issued without approval")

    expect(draft.status).toBe("issued")
    expect(container.textContent).toContain("Issued without approval")

    // Now test Admin self-approval override on a draft owned by the Admin.
    draft.status = "draft"
    draft.reviewStatus = "PendingReview"
    draft.createdByName = "Amgad Anwar"
    await emitLive(["offers", "reviews"])
    await pause(300)

    await act(async () => {
      buttonByText("Approve")?.click()
    })
    await pause(80)
    const approveConfirm = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
    ).find((b) => b.textContent?.trim() === "Approve")
    await act(async () => {
      approveConfirm?.click()
    })
    await waitForText(() => document.body.textContent, "Admin override")

    expect(document.body.textContent).toContain("Admin override")
    await act(async () => {
      buttonByText("Confirm override")?.click()
    })
    await waitForText(() => String(draft.reviewStatus), "Approved")

    expect(draft.reviewStatus).toBe("Approved")
  })

  it("shows Submit/Withdraw in the details header on a saved draft and hides Change status until approved for Sales", async () => {
    const draft = db.offers[1]
    await openOffer(draft.id, "acct-sales")

    // Offer details header (<main> <section>) has Submit for review directly beside Print/Edit/Delete.
    const header = container.querySelector("main section")!
    const headerSubmit = Array.from(header.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Submit for review",
    )
    expect(headerSubmit).toBeDefined()
    expect(
      Array.from(header.querySelectorAll("button")).find(
        (b) => b.textContent?.trim() === "Change status",
      ),
    ).toBeUndefined()

    await act(async () => {
      headerSubmit!.click()
    })
    await waitForText(() => container.textContent, "Withdraw submission")

    expect(draft.reviewStatus).toBe("PendingReview")
    const headerWithdraw = Array.from(
      container.querySelector("main section")!.querySelectorAll("button"),
    ).find((b) => b.textContent?.trim() === "Withdraw submission")
    expect(headerWithdraw).toBeDefined()

    await act(async () => {
      headerWithdraw!.click()
    })
    await waitForText(() => String(draft.reviewStatus), "NotSubmitted")
    expect(draft.reviewStatus).toBe("NotSubmitted")
  })

  it("edits a saved draft in place at /offers/:id/edit and offers Step 1 Submit for review", async () => {
    const draft = db.offers[1]
    draft.releasedAt = new Date().toISOString()
    draft.releasedByName = "Amgad Anwar"
    const countBefore = db.offers.length

    await openOffer(draft.id, "acct-sales")
    await act(async () => {
      buttonByText("Edit")?.click()
    })
    await waitForText(() => container.textContent, "Customer & basics")

    expect(window.location.pathname).toBe(`/offers/${draft.id}/edit`)

    // Since all 5 steps are complete on this saved draft, Submit for review appears on Step 1.
    const step1Submit = buttonByText("Submit for review")
    expect(step1Submit).toBeDefined()

    await act(async () => {
      step1Submit!.click()
    })
    await waitForText(() => window.location.pathname, `/offers/${draft.id}`)
    await pause(250)

    expect(db.offers.length).toBe(countBefore)
    expect(draft.version).toBe(1)
    expect(draft.contentRevision).toBe(2)
    expect(draft.releasedAt).toBeUndefined()
    expect(draft.reviewStatus).toBe("PendingReview")
  })

  it("filters offers list by reviewStatus", async () => {
    db.offers[1].reviewStatus = "PendingReview"
    await openOffer(db.offers[1].id, "acct-sales")
    const backLink = container.querySelector<HTMLAnchorElement>('a[href="/offers"]')
    await act(async () => {
      backLink?.click()
    })
    await waitForText(() => container.textContent, "Review status")

    const reviewSelect = container.querySelector<HTMLSelectElement>(
      'select[aria-label="Review status"]',
    )!
    expect(reviewSelect).not.toBeNull()
    await act(async () => {
      reviewSelect.value = "PendingReview"
      reviewSelect.dispatchEvent(new Event("change", { bubbles: true }))
    })
    await pause(250)

    expect(container.textContent).toContain(db.offers[1].reference)
    expect(container.textContent).not.toContain(db.offers[0].reference)
  })
})
