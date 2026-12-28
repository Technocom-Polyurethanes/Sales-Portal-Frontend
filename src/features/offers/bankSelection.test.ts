import { describe, expect, it } from "vitest"

import type { BankAccount } from "../settings/types"
import {
  activeBankIds,
  banksForOffer,
  defaultBankIds,
  hasBankSelection,
  setAllBanks,
  toggleBank,
} from "./bankSelection"
import { createEmptyDraft, draftToPayload, offerToDraft } from "./draft"
import type { Offer } from "./types"

const banks: BankAccount[] = [
  {
    id: "bank-b",
    bank: "Bank B",
    branch: "Giza",
    accountNumber: "2",
    swift: "",
    iban: "",
    currency: "EGP",
    isActive: true,
    sortOrder: 2,
  },
  {
    id: "bank-a",
    bank: "Bank A",
    branch: "Cairo",
    accountNumber: "1",
    swift: "",
    iban: "",
    currency: "USD",
    isActive: true,
    sortOrder: 1,
  },
  {
    id: "bank-c",
    bank: "Bank C",
    branch: "Alexandria",
    accountNumber: "3",
    swift: "",
    iban: "",
    currency: "EGP",
    isActive: true,
    sortOrder: 3,
  },
  {
    id: "bank-off",
    bank: "Inactive",
    branch: "Cairo",
    accountNumber: "3",
    swift: "",
    iban: "",
    currency: "EGP",
    isActive: false,
    sortOrder: 0,
  },
]

describe("bank account selection", () => {
  it("defaults a new draft to the first two active accounts in sort order", () => {
    const draft = createEmptyDraft({}, banks)

    expect(draft.bankAccountIds).toEqual(["bank-a", "bank-b"])
    expect(defaultBankIds(banks)).toEqual(["bank-a", "bank-b"])
    expect(activeBankIds(banks)).toEqual(["bank-a", "bank-b", "bank-c"])
  })

  it("toggles one account and selects all or none", () => {
    expect(toggleBank(["bank-a"], "bank-b")).toEqual(["bank-a", "bank-b"])
    expect(toggleBank(["bank-a", "bank-b"], "bank-a")).toEqual(["bank-b"])
    expect(setAllBanks(true, banks)).toEqual(["bank-a", "bank-b", "bank-c"])
    expect(setAllBanks(false, banks)).toEqual([])
  })

  it("treats an empty selection as invalid", () => {
    expect(hasBankSelection([])).toBe(false)
    expect(hasBankSelection(["bank-a"])).toBe(true)
  })

  it("sends the selected ids in the offer payload", () => {
    const draft = createEmptyDraft({ bankAccountIds: ["bank-b"] }, banks)
    const payload = draftToPayload(draft, { version: 1 })

    expect(payload.bankAccountIds).toEqual(["bank-b"])
  })

  it("maps a null selection to the default accounts when editing", () => {
    const offer = {
      reference: "1/OCT./YL/AA",
      customerId: "cust-1",
      attention: "",
      issueDate: "2026-10-21",
      currency: "EGP",
      paymentTermId: "term-1",
      lines: [],
      delivery: [],
      taxPercent: 14,
      otherTaxEnabled: false,
      otherTaxPercent: 0,
      orderDiscountPercent: 0,
      notes: "",
      documentLanguage: "en",
      bankAccountIds: null,
    } as unknown as Offer

    expect(offerToDraft(offer, banks).bankAccountIds).toEqual([
      "bank-a",
      "bank-b",
    ])
    expect(
      offerToDraft({ ...offer, bankAccountIds: ["bank-b"] }, banks)
        .bankAccountIds,
    ).toEqual(["bank-b"])
  })
})

describe("banksForOffer with a deactivated account", () => {
  const retired = banks.map((bank) =>
    bank.id === "bank-b" ? { ...bank, isActive: false } : bank,
  )
  const ids = (list: BankAccount[]) => list.map((bank) => bank.id)

  it("keeps it on an issued offer and leaves it off a draft", () => {
    expect(ids(banksForOffer(retired, ["bank-b"], true))).toEqual(["bank-b"])
    expect(banksForOffer(retired, ["bank-b"])).toEqual([])
  })

  it("uses the printed accounts when an issued offer has no selection", () => {
    expect(ids(banksForOffer(retired, null, true, [{ accountNumber: "2" }]))).toContain(
      "bank-b",
    )
    expect(ids(banksForOffer(retired, null, true))).not.toContain("bank-b")
  })

  it("is not carried into a new version", () => {
    const offer = { ...createEmptyDraft(), lines: [] }
    const draft = offerToDraft(
      { ...offer, bankAccountIds: ["bank-a", "bank-b"] } as unknown as Offer,
      retired,
    )
    expect(draft.bankAccountIds).toEqual(["bank-a"])
  })
})

describe("banksForOffer", () => {
  it("returns every active account for a legacy null selection", () => {
    const active = banks.filter((bank) => bank.isActive !== false)
    expect(banksForOffer(banks, null)).toEqual(active)
    expect(banksForOffer(banks, undefined)).toEqual(active)
  })

  it("filters the settings accounts to the offer selection", () => {
    expect(banksForOffer(banks, ["bank-b"]).map((bank) => bank.id)).toEqual([
      "bank-b",
    ])
  })
})

describe("large bank lists", () => {
  const many: BankAccount[] = Array.from({ length: 40 }, (_, index) => ({
    id: `b${index}`,
    bank: index % 2 ? "Alpha Bank" : "Beta Bank",
    branch: `Branch ${index}`,
    accountNumber: `ACC-${1000 + index}`,
    swift: "",
    iban: "",
    currency: index % 4 === 0 ? "USD" : "EGP",
    isActive: true,
    sortOrder: index,
  }))

  it("filters by text and currency", async () => {
    const { filterBanks } = await import("./bankSelection")
    expect(filterBanks(many, "acc-1007", null).map((bank) => bank.id)).toEqual(["b7"])
    expect(filterBanks(many, "", "USD")).toHaveLength(10)
    expect(filterBanks(many, "alpha", "USD")).toHaveLength(0)
  })

  it("selects and clears only the shown banks", async () => {
    const { filterBanks, setBanks } = await import("./bankSelection")
    const shown = filterBanks(many, "alpha", null)
    const picked = setBanks(["b0"], shown, true)
    expect(picked).toHaveLength(21)
    expect(setBanks(picked, shown, false)).toEqual(["b0"])
  })
})
