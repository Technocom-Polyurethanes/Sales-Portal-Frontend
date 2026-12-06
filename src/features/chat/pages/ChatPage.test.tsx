// @vitest-environment jsdom

import "fake-indexeddb/auto"

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import "@/mock"
import App from "../../../app/App"
import { clearCache } from "../../../lib/cache/queryCache"
import { db } from "../../../mock/db"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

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

if (!globalThis.crypto?.randomUUID) {
  Object.defineProperty(globalThis.crypto, "randomUUID", {
    value: () => `${Math.random().toString(16).slice(2)}-uuid`,
  })
}

const pause = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })

describe("Chats page", () => {
  let container: HTMLDivElement
  let root: Root

  const waitFor = async (text: string) => {
    for (let tries = 0; tries < 60; tries += 1) {
      if (container.textContent?.includes(text)) return
      await pause(50)
    }
  }

  const click = async (label: string) => {
    const target = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes(label),
    )
    expect(target, `button "${label}"`).toBeTruthy()
    await act(async () => target!.click())
  }

  beforeEach(() => {
    clearCache()
    vi.restoreAllMocks()
    localStorage.setItem("technocom.session", "active")
    localStorage.setItem("sales_portal_jwt", "test-token")
    window.history.pushState({}, "", "/chats")
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    localStorage.clear()
    window.history.pushState({}, "", "/")
  })

  it("lists the pinned announcements and the seeded conversation", async () => {
    await act(async () => root.render(<App />))

    await waitFor("Announcements")
    await waitFor("Youssef Ali")

    expect(container.textContent).toContain("The offer for Cairo was sent.")
  })

  it("opens a thread and shows its history", async () => {
    await act(async () => root.render(<App />))
    await waitFor("Youssef Ali")

    await click("Youssef Ali")

    await waitFor("Good morning! Did the customer confirm the quantities?")
    expect(container.querySelector('[aria-label="Youssef Ali"]')).toBeTruthy()
  })

  it("opens the announcements thread", async () => {
    await act(async () => root.render(<App />))
    await waitFor("Announcements")

    await click("Announcements")

    await waitFor("Reminder: the new offer template is available in Settings.")
  })

  it("sends a message: the optimistic bubble is replaced by the server one", async () => {    await act(async () => root.render(<App />))
    await waitFor("Youssef Ali")
    await click("Youssef Ali")
    await waitFor("Good morning! Did the customer confirm the quantities?")

    const textarea = container.querySelector("textarea")!
    const setter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )!.set!
    await act(async () => {
      setter.call(textarea, "Hello from the test")
      textarea.dispatchEvent(new Event("input", { bubbles: true }))
    })
    console.log("TEXTAREA_AFTER_INPUT", (container.querySelector("textarea") as HTMLTextAreaElement).value)

    const send = container.querySelector('button[aria-label="Send"]') as HTMLButtonElement
    expect(send).toBeTruthy()
    // Enter sends on a fine pointer (the jsdom default); the form submit path is the same.
    await act(async () => {
      textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
    })

    await waitFor("Hello from the test")
    // Let the mock's latency pass: the outbox item is removed and only the stored message stays.
    await pause(500)
    const thread = container.querySelector('[aria-label="Youssef Ali"]')!
    const occurrences = (thread.textContent?.match(/Hello from the test/g) ?? []).length
    expect(occurrences).toBe(1)
    expect((container.querySelector("textarea") as HTMLTextAreaElement).value).toBe("")
  })

  it("renders a mentioned offer as a link to the offer", async () => {
    await act(async () => root.render(<App />))
    await waitFor("Youssef Ali")
    await click("Youssef Ali")
    await waitFor("The offer for Cairo was sent.")

    const link = container.querySelector('a[href^="/offers/"]') as HTMLAnchorElement
    expect(link).toBeTruthy()
    expect(link.getAttribute("href")).toBe(`/offers/${db.offers[0].id}`)
  })

  it("searches offers from the composer", async () => {
    await act(async () => root.render(<App />))
    await waitFor("Youssef Ali")
    await click("Youssef Ali")

    const mention = container.querySelector(
      'button[aria-label="Mention an offer"]',
    ) as HTMLButtonElement
    expect(mention).toBeTruthy()
    await act(async () => mention.click())

    // Debounce (300 ms) plus the mock latency (120 ms).
    await pause(600)
    const result = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes(db.offers[0].reference),
    )
    expect(result, "an offer result").toBeTruthy()
  })
})
