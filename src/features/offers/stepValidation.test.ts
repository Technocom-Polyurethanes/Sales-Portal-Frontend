import { describe, expect, it } from "vitest"

import { createEmptyDraft } from "./draft"
import {
  furthestOpenStep,
  validateAllSteps,
  validateStep,
  type StepValidationContext,
} from "./stepValidation"
import type { OfferDraft, OfferDraftLine } from "./types"

const ctx: StepValidationContext = {
  sequenceRequired: false,
  hasPaymentTerms: true,
  hasPackageTypes: true,
}

function line(patch: Partial<OfferDraftLine> = {}): OfferDraftLine {
  return {
    id: "l1",
    productId: "p1",
    materialName: "Resin",
    category: "resin",
    ratePerKg: 10,
    discountPercent: 0,
    packaging: [
      {
        id: "r1",
        packageTypeId: "drum",
        weightPerPackageKg: 200,
        packages: 2,
      } as OfferDraftLine["packaging"][number],
    ],
    ...patch,
  } as OfferDraftLine
}

function filled(patch: Partial<OfferDraft> = {}): OfferDraft {
  return {
    ...createEmptyDraft({ paymentTermId: "cheque-30" }, []),
    customerId: "c1",
    bankAccountIds: ["b1"],
    lines: [line()],
    ...patch,
  }
}

describe("step validation", () => {
  it("needs a customer, a date, a currency and payment terms on the first step", () => {
    const draft = filled({ customerId: "", issueDate: "", paymentTermId: "" })
    const fields = validateStep(0, draft, ctx).map((issue) => issue.field)
    expect(fields).toEqual(["offer-customer", "offer-date", "offer-term"])
  })

  it("does not require payment terms the catalog does not offer", () => {
    const draft = filled({ paymentTermId: "" })
    expect(validateStep(0, draft, { ...ctx, hasPaymentTerms: false })).toEqual([])
  })

  it("requires the starting number only on the first offer", () => {
    const draft = filled({ sequence: 0 })
    expect(validateStep(0, draft, ctx)).toEqual([])
    expect(
      validateStep(0, draft, { ...ctx, sequenceRequired: true }).map((i) => i.field),
    ).toEqual(["offer-sequence"])
  })

  it("needs a material with a price and complete packaging", () => {
    expect(validateStep(1, filled({ lines: [] }), ctx)).toHaveLength(1)
    expect(validateStep(1, filled(), ctx)).toEqual([])

    const noPrice = validateStep(1, filled({ lines: [line({ ratePerKg: 0 })] }), ctx)
    expect(noPrice.map((i) => i.message)).toEqual(["offers.builder.validation.rate"])
    expect(noPrice[0]?.params).toEqual({ name: "Resin" })

    const noPackaging = validateStep(
      1,
      filled({ lines: [line(), line({ id: "l2", packaging: [] })] }),
      ctx,
    )
    expect(noPackaging.map((i) => i.message)).toEqual([
      "offers.builder.validation.packagingMissing",
    ])

    const noCount = line()
    noCount.packaging[0]!.packages = 0
    expect(
      validateStep(1, filled({ lines: [line(), noCount] }), ctx).map((i) => i.message),
    ).toEqual(["offers.builder.validation.packagingPackages"])
  })

  it("accepts a price-only offer whose lines have no packages", () => {
    const zeroRow = { ...line().packaging[0]!, packages: 0 }

    for (const lines of [
      [line({ packaging: [] })],
      [line({ packaging: [zeroRow] })],
    ]) {
      expect(validateStep(1, filled({ lines }), ctx)).toEqual([])
    }
  })

  it("rejects an unknown unit on a material line", () => {
    const issues = validateStep(1, filled({ lines: [line({ uom: "bag" as any })] }), ctx)

    expect(issues.map((issue) => issue.message)).toEqual([
      "offers.builder.validation.uom",
    ])
  })

  it("keeps the tax and the discount between 0 and 100", () => {
    expect(validateStep(2, filled({ taxPercent: 14, orderDiscountPercent: 10 }), ctx)).toEqual([])
    expect(validateStep(2, filled({ taxPercent: 140 }), ctx)).toHaveLength(1)
    expect(validateStep(2, filled({ orderDiscountPercent: -1 }), ctx)).toHaveLength(1)
  })

  it("treats the delivery schedule as optional but wants a date on every batch", () => {
    expect(validateStep(3, filled({ delivery: [] }), ctx)).toEqual([])
    const batch = { id: "d1", batchNumber: 2, date: "", allocations: [] }
    const issues = validateStep(3, filled({ delivery: [batch] }), ctx)
    expect(issues[0]?.params).toEqual({ number: 2 })
  })

  it("allows an offer without bank accounts", () => {
    expect(validateStep(4, filled({ bankAccountIds: [] }), ctx)).toEqual([])
  })

  it("lets drafts through with only a customer and a material", () => {
    const draft = filled({ customerId: "", lines: [], bankAccountIds: [], issueDate: "" })
    const blocking = validateAllSteps(draft, ctx)
      .flat()
      .filter((issue) => issue.blocksDraft)
    expect(blocking.map((issue) => issue.message)).toEqual([
      "offers.builder.validation.customer",
      "offers.builder.validation.lines",
    ])
  })

  it("stops at the first incomplete step and opens everything once all are complete", () => {
    expect(furthestOpenStep(validateAllSteps(filled({ customerId: "" }), ctx))).toBe(0)
    expect(furthestOpenStep(validateAllSteps(filled({ lines: [] }), ctx))).toBe(1)
    expect(furthestOpenStep(validateAllSteps(filled(), ctx))).toBe(4)
  })

  it("blocks draft saving and step advance while a cross-year conflict is active", () => {
    const issues = validateStep(0, filled(), { ...ctx, crossYearConflictYear: 2027 })
    expect(issues).toEqual([
      {
        field: "offer-date",
        message: "offers.builder.validation.crossYearDate",
        params: { year: 2027 },
        blocksDraft: true,
      },
    ])
    expect(
      furthestOpenStep(validateAllSteps(filled(), { ...ctx, crossYearConflictYear: 2027 })),
    ).toBe(0)
  })
})

describe("delivery step validation", () => {
  it("asks for the wording when the delivery is described as text", () => {
    const draft = filled({ deliveryMode: "text", deliveryText: "   " })

    expect(validateStep(3, draft, ctx).map((issue) => issue.field)).toEqual([
      "offer-delivery-text",
    ])
    expect(validateStep(3, { ...draft, deliveryText: "Ready stock." }, ctx)).toEqual([])
  })

  it("does not check the batches of an offer that uses text delivery", () => {
    const draft = filled({
      deliveryMode: "text",
      deliveryText: "Ready stock.",
      delivery: [{ id: "b1", batchNumber: 1, date: "", allocations: [] }],
    })

    expect(validateStep(3, draft, ctx)).toEqual([])
  })

  it("still needs a date on every batch in batches mode", () => {
    const draft = filled({
      deliveryMode: "batches",
      delivery: [{ id: "b1", batchNumber: 1, date: "", allocations: [] }],
    })

    expect(validateStep(3, draft, ctx).map((issue) => issue.message)).toEqual([
      "offers.builder.validation.batchDate",
    ])
  })

  it("never blocks saving a draft over the delivery text", () => {
    const draft = filled({ deliveryMode: "text", deliveryText: "" })

    expect(validateStep(3, draft, ctx).some((issue) => issue.blocksDraft)).toBe(false)
  })
})
