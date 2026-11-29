import { dueDateFrom } from "../../lib/calculations/dueDate"
import {
  packagingBreakdown,
  totalPackages,
  totalQuantityKg,
  type PackagingBreakdown,
} from "../../lib/calculations/packaging"
import { roundMoney } from "../../lib/calculations/round"
import { billedQuantity, normalizeUom } from "../../lib/calculations/uom"
import {
  OTHER_TAX_PERCENT,
  calculateTotals,
  type Totals,
} from "../../lib/calculations/tax"
import type { OfferDraft, OfferDraftLine } from "./types"

/** The computed numbers of one material line. */
export type DraftLineCalculation = {
  id: string
  quantityKg: number
  packages: number
  uom: ReturnType<typeof normalizeUom>
  quantity: number
  amount: number
  breakdown: PackagingBreakdown[]
}

/** Everything the builder derives from the current draft. */
export type DraftCalculations = {
  lines: DraftLineCalculation[]
  subtotal: number
  totals: Totals
  reference: string
  dueDate: string
  /** Packages already scheduled per product. */
  scheduled: Record<string, number>
  /** Packages still waiting for a delivery date. */
  remaining: Record<string, number>
  /** Packages ordered per product, across every line of that material. */
  ordered: Record<string, number>
  /** Average weight of one package per product, used by the delivery weights. */
  weightPerPackage: Record<string, number>
  scheduledByRow?: Record<string, number>
  orderedByRow?: Record<string, number>
}

/** Packages of one material across every line that uses it. */
export function orderedPackages(
  lines: OfferDraftLine[],
  productId: string,
): number {
  return lines.reduce(
    (sum, line) =>
      line.productId === productId ? sum + totalPackages(line.packaging) : sum,
    0,
  )
}

/** Amount of one material line, discount included. */
export function draftLineAmount(line: OfferDraftLine): number {
  const quantity = billedQuantity(
    line.uom,
    totalQuantityKg(line.packaging),
    totalPackages(line.packaging),
  )
  const rate = Number.isFinite(line.ratePerKg) ? line.ratePerKg : 0
  const discount = Math.min(
    100,
    Math.max(
      0,
      Number.isFinite(line.discountPercent) ? line.discountPercent : 0,
    ),
  )
  return roundMoney(quantity * rate * (1 - discount / 100))
}

/** Computes every number shown next to the builder fields. */
export function calculateDraft(draft: OfferDraft): DraftCalculations {
  const lines = draft.lines.map((line) => {
    const quantityKg = totalQuantityKg(line.packaging)
    const packages = totalPackages(line.packaging)
    return {
      id: line.id,
      quantityKg,
      packages,
      uom: normalizeUom(line.uom),
      quantity: billedQuantity(line.uom, quantityKg, packages),
      amount: draftLineAmount(line),
      breakdown: packagingBreakdown(line.packaging),
    }
  })

  const subtotal = roundMoney(lines.reduce((sum, line) => sum + line.amount, 0))

  const totals = calculateTotals({
    subtotal,
    taxPercent: draft.taxPercent,
    otherTaxEnabled: draft.otherTaxEnabled,
    otherTaxPercent: draft.otherTaxEnabled ? OTHER_TAX_PERCENT : 0,
    orderDiscountPercent: draft.orderDiscountPercent,
  })

  const scheduled: Record<string, number> = {}
  const scheduledByRow: Record<string, number> = {}
  for (const batch of draft.delivery) {
    for (const allocation of batch.allocations) {
      const allocationProductId =
        allocation.productId ?? allocation.materialId ?? ""
      scheduled[allocationProductId] =
        (scheduled[allocationProductId] ?? 0) + allocation.packages
      if (allocation.packagingRowId) {
        scheduledByRow[allocation.packagingRowId] =
          (scheduledByRow[allocation.packagingRowId] ?? 0) + allocation.packages
      }
    }
  }

  const ordered: Record<string, number> = {}
  const orderedByRow: Record<string, number> = {}
  const quantity: Record<string, number> = {}
  for (const line of draft.lines) {
    const pid = (line as any).productId || (line as any).materialId || ""
    ordered[pid] =
      (ordered[pid] ?? 0) + totalPackages(line.packaging)
    quantity[pid] =
      (quantity[pid] ?? 0) + totalQuantityKg(line.packaging)
    for (const row of line.packaging) {
      orderedByRow[row.id] = row.packages
    }
  }

  const weightPerPackage: Record<string, number> = {}
  for (const productId of Object.keys(ordered)) {
    weightPerPackage[productId] =
      ordered[productId] > 0
        ? roundMoney(quantity[productId] / ordered[productId])
        : 0
  }

  const remaining: Record<string, number> = {}
  for (const productId of Object.keys(ordered)) {
    remaining[productId] = Math.max(
      0,
      ordered[productId] - (scheduled[productId] ?? 0),
    )
  }
  const result: DraftCalculations = {
    lines,
    subtotal,
    totals,
    reference: draft.reference,
    dueDate: dueDateFrom(draft.issueDate, draft.paymentTermId),
    scheduled,
    remaining,
    ordered,
    weightPerPackage,
    scheduledByRow,
    orderedByRow,
  }
  return result
}
