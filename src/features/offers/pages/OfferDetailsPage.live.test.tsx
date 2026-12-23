// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import "@/mock"
import App from "../../../app/App"
import { clearCache, invalidate } from "../../../lib/cache/queryCache"
import { live } from "../../../lib/live"
import { cacheTagsFor, type LiveTopic } from "../../../lib/live/topics"
import { db } from "../../../mock/db"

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
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const pause = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })

describe("offer details page with live updates", () => {
  let container: HTMLDivElement
  let root: Root | undefined
  let subscriptions: Array<{
    topics: readonly LiveTopic[]
    listener: (topics: LiveTopic[]) => void
  }>
  let originalCustomerName: string
  let originalProductName: string

  const waitForLoaded = async () => {
    await pause(150)
    for (let tries = 0; tries < 40; tries += 1) {
      if (!container.querySelector('[aria-busy="true"]') && container.querySelector("article.offer-document")) {
        break
      }
      await pause(100)
    }
    await pause(50)
  }

  const waitForText = async (target: () => string, expected: string) => {
    for (let tries = 0; tries < 40; tries += 1) {
      if (target().includes(expected)) return
      await pause(100)
    }
  }

  const emitLive = async (topics: LiveTopic[]) => {
    const tags = cacheTagsFor(topics)
    if (tags.length > 0) invalidate(...tags)
    await act(async () => {
      for (const subscription of [...subscriptions]) {
        const matching = topics.filter((topic) =>
          subscription.topics.includes(topic),
        )
        if (matching.length > 0) subscription.listener(matching)
      }
    })
  }

  beforeEach(() => {
    clearCache()
    subscriptions = []
    vi.spyOn(live, "subscribe").mockImplementation((topics, listener) => {
      const entry = { topics, listener }
      subscriptions.push(entry)
      return () => {
        subscriptions = subscriptions.filter((item) => item !== entry)
      }
    })
    localStorage.setItem("technocom.session", "active")
    localStorage.setItem("sales_portal_jwt", "test-token")
    container = document.createElement("div")
    document.body.appendChild(container)
    originalCustomerName = db.customers[0].name
    originalProductName = db.products[0].name
  })

  afterEach(async () => {
    await act(async () => root?.unmount())
    container.remove()
    localStorage.clear()
    window.history.pushState({}, "", "/")
    db.customers[0].name = originalCustomerName
    db.products[0].name = originalProductName
    vi.restoreAllMocks()
  })

  it("updates both summary and PDF preview in place when a customer or product is renamed", async () => {
    const offer = db.offers[0]
    const customer = db.customers.find((entry) => entry.id === offer.customerId)!
    const product = db.products.find(
      (entry) => entry.id === offer.lines[0].productId,
    )!
    originalCustomerName = customer.name
    originalProductName = product.name

    db.session.userId = "acct-admin"
    window.history.pushState({}, "", `/offers/${offer.id}`)
    root = createRoot(container)
    await act(async () => root!.render(<App />))
    await waitForLoaded()

    const detailsSubscription = subscriptions.find(
      (item) =>
        item.topics.includes("offers") &&
        item.topics.includes("customers") &&
        item.topics.includes("materials"),
    )
    expect(detailsSubscription).toBeTruthy()
    expect(detailsSubscription!.topics).toEqual(
      expect.arrayContaining(["offers", "customers", "materials", "catalog", "banks"]),
    )

    const summaryText = () =>
      container.querySelector("main")?.textContent?.replace(
        container.querySelector("article.offer-document")?.textContent ?? "",
        "",
      ) ?? ""
    const previewText = () =>
      container.querySelector("article.offer-document")?.textContent ?? ""

    expect(summaryText()).toContain(originalCustomerName)
    expect(previewText()).toContain(originalCustomerName)
    expect(summaryText()).toContain(originalProductName)
    expect(previewText()).toContain(originalProductName)

    const renamedCustomer = "Duravit Egypt Live Rename"
    customer.name = renamedCustomer
    await emitLive(["customers"])
    await waitForText(previewText, renamedCustomer)

    expect(summaryText()).toContain(renamedCustomer)
    expect(previewText()).toContain(renamedCustomer)

    const renamedProduct = "DALTORIM EG 26200 Live Rename"
    product.name = renamedProduct
    await emitLive(["materials"])
    await waitForText(previewText, renamedProduct)

    expect(summaryText()).toContain(renamedProduct)
    expect(previewText()).toContain(renamedProduct)
  })
})
