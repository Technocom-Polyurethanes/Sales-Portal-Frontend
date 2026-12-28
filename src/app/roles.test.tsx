// @vitest-environment jsdom

import { act } from "react"

import { createRoot, type Root } from "react-dom/client"

import { afterEach, beforeEach, describe, expect, it } from "vitest"

import "@/mock"

import { clearCache } from "../lib/cache/queryCache"

import { db } from "../mock/db"

import App from "./App"

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// Sileo reads the system theme; jsdom has no matchMedia.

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

const pause = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })

const ADMIN = "acct-admin"

const SALES = "acct-sales"

const ACCOUNTANT = "acct-accountant"

describe("what each role sees", () => {
  let container: HTMLDivElement

  let root: Root | undefined

  const open = async (path: string, userId: string) => {
    if (root) {
      await act(async () => root?.unmount())

      root = undefined
    }

    db.session.userId = userId

    window.history.pushState({}, "", path)

    root = createRoot(container)

    await act(async () => {
      root!.render(<App />)
    })

    // The mock API answers after a short delay: wait until nothing is loading any more.

    await pause(150)

    for (let tries = 0; tries < 40; tries += 1) {
      if (!container.querySelector('[aria-busy="true"]')) break

      await pause(100)
    }

    await pause(50)

    return container.textContent ?? ""
  }

  const navLinks = () =>
    Array.from(container.querySelectorAll("aside a")).map((a) =>
      a.getAttribute("href"),
    )

  const deleteButtons = () =>
    container.querySelectorAll<HTMLButtonElement>(
      'button[data-testid="delete-button"]',
    )

  beforeEach(() => {
    clearCache()

    localStorage.setItem("technocom.session", "active")

    localStorage.setItem("sales_portal_jwt", "test-token")

    container = document.createElement("div")

    document.body.appendChild(container)
  })

  afterEach(async () => {
    await act(async () => root?.unmount())

    container.remove()

    localStorage.clear()

    window.history.pushState({}, "", "/")

    db.session.userId = ADMIN
  })

  it("shows the admin the Users, System and Data Import links", async () => {
    await open("/", ADMIN)

    expect(navLinks()).toContain("/users")

    expect(navLinks()).toContain("/system-status")

    expect(navLinks()).toContain("/import")
  })

  it("hides the Users link from sales and keeps the Data Import link away from them too", async () => {
    await open("/", SALES)

    expect(navLinks()).not.toContain("/users")

    expect(navLinks()).not.toContain("/system-status")

    expect(navLinks()).not.toContain("/import")

    expect(navLinks()).toContain("/offers")
  })

  it("lets the accountant import data but not see Users", async () => {
    await open("/", ACCOUNTANT)

    expect(navLinks()).toContain("/import")

    expect(navLinks()).not.toContain("/users")

    expect(navLinks()).not.toContain("/system-status")
  })

  it("shows catalogue and offer delete buttons to sales but not on users", async () => {
    await open("/customers", SALES)

    expect(deleteButtons().length).toBeGreaterThan(0)

    await open("/offers", SALES)

    expect(deleteButtons().length).toBeGreaterThan(0)
  })

  it("shows catalogue deletes but no offer deletes to the accountant", async () => {
    await open("/customers", ACCOUNTANT)

    expect(deleteButtons().length).toBeGreaterThan(0)

    await open("/offers", ACCOUNTANT)

    expect(deleteButtons()).toHaveLength(0)
  })

  it("asks for confirmation before deleting", async () => {
    await open("/customers", ADMIN)

    await act(async () => {
      deleteButtons()[0].click()
    })

    const dialog = container.querySelector('[role="dialog"]')

    expect(dialog?.textContent).toContain("will be permanently deleted")
  })

  it("warns that deleting an offer removes all of its versions", async () => {
    await open("/offers", ADMIN)

    await act(async () => {
      deleteButtons()[0].click()
    })

    const dialog = container.querySelector('[role="dialog"]')
    expect(dialog?.textContent).toContain("every version")
  })

  it("renders the Users screen for the admin", async () => {
    const text = await open("/users", ADMIN)

    expect(text).toContain("New user")

    expect(text).toContain("Youssef Ali")

    expect(text).toContain("Hassan Mahmoud")
  })

  // Each role is checked against somebody else's name: its own shows in the sidebar.

  it.each([
    ["sales", SALES, "Hassan Mahmoud"],

    ["accountant", ACCOUNTANT, "Youssef Ali"],
  ])("blocks the Users screen for %s", async (_name, userId, someoneElse) => {
    const text = await open("/users", userId)

    expect(text).toContain("You don't have access to this page")

    expect(text).not.toContain("New user")

    expect(text).not.toContain(someoneElse)
  })

  it("blocks the data import screen for sales", async () => {
    const text = await open("/import", SALES)

    expect(text).toContain("You don't have access to this page")
  })

  it("blocks the offer builder for the accountant", async () => {
    const text = await open("/offers/new", ACCOUNTANT)

    expect(text).toContain("You don't have access to this page")
  })

  it("shows the creator and creation time on every offer card", async () => {
    const text = await open("/offers", SALES)

    expect(text).toContain("Created by")

    expect(text).toContain("Amgad Anwar")

    expect(text).toContain("Loc/3089-2026/YL/AA")
  })

  it("gives sales the New offer button and the accountant none", async () => {
    const sales = await open("/offers", SALES)

    expect(sales).toContain("Create new offer")

    await act(async () => root?.unmount())

    container.innerHTML = ""

    clearCache()

    const accountant = await open("/offers", ACCOUNTANT)

    expect(accountant).not.toContain("Create new offer")

    expect(accountant).toContain("Loc/3089-2026/YL/AA")
  })

  it("lets sales add a customer but not edit one", async () => {
    const text = await open("/customers", SALES)

    expect(text).toContain("New customer")

    const editButtons = Array.from(container.querySelectorAll("button")).filter(
      (button) => button.textContent?.trim() === "Edit",
    )

    expect(editButtons).toHaveLength(0)
  })

  it("lets the accountant edit customers", async () => {
    await open("/customers", ACCOUNTANT)

    const editButtons = Array.from(container.querySelectorAll("button")).filter(
      (button) => button.textContent?.trim() === "Edit",
    )

    expect(editButtons.length).toBeGreaterThan(0)
  })

  it("lets a reviewer read offers and customers without any write, delete, import or admin actions", async () => {
    const reviewerId = "acct-reviewer-test"
    db.accounts.push({
      id: reviewerId,
      username: "reviewer.test",
      fullName: "Nadia Reviewer",
      initials: "NR",
      email: "nadia@technocom.eg",
      role: "Reviewer",
      isActive: true,
      createdAt: "2026-10-01T09:00:00Z",
      updatedAt: "2026-10-01T09:00:00Z",
    })

    try {
      const homeText = await open("/", reviewerId)
      expect(homeText).toContain("Reviewer")
      expect(navLinks()).toContain("/offers")
      expect(navLinks()).not.toContain("/users")
      expect(navLinks()).not.toContain("/import")
      expect(navLinks()).not.toContain("/system-status")

      const offersText = await open("/offers", reviewerId)
      expect(offersText).toContain("Loc/3089-2026/YL/AA")
      expect(offersText).not.toContain("Create new offer")
      expect(deleteButtons()).toHaveLength(0)

      const customersText = await open("/customers", reviewerId)
      expect(customersText).not.toContain("New customer")
      expect(deleteButtons()).toHaveLength(0)

      expect(await open("/offers/new", reviewerId)).toContain(
        "You don't have access to this page",
      )
      expect(await open("/users", reviewerId)).toContain(
        "You don't have access to this page",
      )
    } finally {
      const idx = db.accounts.findIndex((a) => a.id === reviewerId)
      if (idx >= 0) db.accounts.splice(idx, 1)
    }
  })

  it("lets an admin select and create a Reviewer user", async () => {
    const initialCount = db.accounts.length
    await open("/users", ADMIN)

    const newUserBtn = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent?.includes("New user"),
    )
    expect(newUserBtn).toBeDefined()
    await act(async () => {
      newUserBtn!.click()
    })

    const roleSelect = document.getElementById("user-role") as HTMLSelectElement
    expect(roleSelect).not.toBeNull()
    expect(Array.from(roleSelect.options).map((o) => o.value)).toContain(
      "Reviewer",
    )

    const setField = (
      id: string,
      val: string,
      isSelect = false,
    ) => {
      const el = document.getElementById(id) as
        | HTMLInputElement
        | HTMLSelectElement
      const proto = isSelect
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, val)
      el.dispatchEvent(
        new Event(isSelect ? "change" : "input", { bubbles: true }),
      )
    }

    await act(async () => {
      setField("user-full-name", "Mona Reviewer")
      setField("user-username", "reviewer.new")
      setField("user-initials", "MR")
      setField("user-role", "Reviewer", true)
      setField("user-password", "securepass123")
    })

    const saveBtn = Array.from(document.querySelectorAll("button"))
      .filter((b) => b.textContent?.trim() === "Save")
      .pop()!
    await act(async () => {
      saveBtn.click()
    })
    await pause(250)

    const created = db.accounts.find((a) => a.username === "reviewer.new")
    expect(created?.role).toBe("Reviewer")

    while (db.accounts.length > initialCount) {
      db.accounts.pop()
    }
  })
})
