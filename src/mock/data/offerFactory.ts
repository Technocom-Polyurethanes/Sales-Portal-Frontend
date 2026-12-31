import { dueDateFrom } from "../../lib/calculations/dueDate"
import {
  totalPackages,
  totalQuantityKg,
  type PackagingLine,
} from "../../lib/calculations/packaging"
import { buildOfferReference } from "../../lib/calculations/reference"
import {
  billedQuantity,
  normalizeUom,
  type OfferUom,
} from "../../lib/calculations/uom"
import { calculateTotals } from "../../lib/calculations/tax"
import type {
  DeliveryAllocation,
  DeliveryBatch,
  Offer,
  OfferLine,
  OfferStatus,
} from "../../features/offers/types"
import { customers } from "./customers"
import { products } from "./products"

export type PackagingSpec = {
  typeId: string
  typeName: string
  weightKg: number
  packages: number
}

export type LineSpec = {
  productId: string
  uom?: OfferUom
  ratePerKg: number
  packaging: PackagingSpec[]
}

export type DeliverySpec = {
  date: string
  allocations: DeliveryAllocation[]
}

export type OfferSpec = {
  sequence: number
  /** Who created the offer; defaults to the first workspace user. */
  createdByName?: string
  customerIndex: number
  issueDate: string
  status: OfferStatus
  version: number
  lines: LineSpec[]
  taxPercent?: number
  otherTaxEnabled?: boolean
  otherTaxPercent?: number
  advancePayment?: number
  notes?: string
  delivery?: DeliverySpec[]
  documentLanguage?: "en" | "ar"
}

/** Shorthand for a packaging row inside a mock offer. */
export const packaging = (
  typeId: string,
  typeName: string,
  weightKg: number,
  packages: number,
): PackagingSpec => ({
  typeId,
  typeName,
  weightKg,
  packages,
})

function buildLines(specs: LineSpec[]): OfferLine[] {
  return specs.map((spec, index) => {
    const product = products.find((item) => item.id === spec.productId)
    const rows: PackagingLine[] = spec.packaging.map((row, rowIndex) => ({
      id: `line-${index + 1}-pack-${rowIndex + 1}`,
      packageTypeId: row.typeId,
      packageTypeName: row.typeName,
      weightPerPackageKg: row.weightKg,
      packages: row.packages,
    }))
    const quantityKg = totalQuantityKg(rows)
    const uom = normalizeUom(spec.uom)
    const quantity = billedQuantity(uom, quantityKg, totalPackages(rows))

    return {
      id: `line-${index + 1}`,
      productId: spec.productId,
      materialName: product?.name ?? "Material",
      materialCode: product?.code ?? "—",
      category: product?.category ?? "Material",
      packaging: rows,
      quantityKg,
      uom,
      quantity,
      ratePerKg: spec.ratePerKg,
      discountPercent: 0,
      amount: Math.round(quantity * spec.ratePerKg * 100) / 100,
      showSpecifications: false,
    }
  })
}

function buildDelivery(
  issueDate: string,
  batches: DeliverySpec[] | undefined,
  lines?: OfferLine[],
): DeliveryBatch[] {
  return (batches ?? []).map((batch, index) => ({
    id: `batch-${index + 1}`,
    batchNumber: index + 1,
    date: batch.date,
    allocations: batch.allocations.map((allocation) => {
      if (allocation.packagingRowId) return allocation
      const line = lines?.find((l) => l.productId === allocation.productId)
      if (!line) return allocation
      const row = line.packaging.find((r, i) => i === (allocation as any).rowIndex || !allocation.packagingRowId) ?? line.packaging[0]
      if (!row) return allocation
      return {
        ...allocation,
        packagingRowId: row.id,
        packageTypeId: row.packageTypeId,
        packageTypeName: row.packageTypeName,
        weightPerPackageKg: row.weightPerPackageKg,
      }
    }),
  }))
}

/** Builds a complete offer (including its totals) from a compact spec. */
export function buildOffer(spec: OfferSpec): Offer {
  const customer = customers[spec.customerIndex]
  const lines = buildLines(spec.lines)
  const subtotal = lines.reduce((sum, line) => sum + line.amount, 0)

  const totals = calculateTotals({
    subtotal,
    taxPercent: spec.taxPercent ?? 14,
    otherTaxEnabled: spec.otherTaxEnabled ?? false,
    otherTaxPercent: spec.otherTaxPercent ?? 0,
    advancePayment: spec.advancePayment ?? 0,
    orderDiscountPercent: 0,
  })

  const delivery = buildDelivery(spec.issueDate, spec.delivery, lines)

  // For non-draft offers, set updatedAt to a date in the current month (December 2026)
  // to simulate when they were accepted/issued
  const issueDateTime = `${spec.issueDate}T09:30:00Z`
  const updatedAt =
    spec.status !== "draft" ? "2026-12-03T14:22:00Z" : issueDateTime

  return {
    id: `offer-${spec.sequence}`,
    reference: buildOfferReference("Loc", spec.sequence, "AA", spec.issueDate),
    offerType: "Loc",
    customerId: customer.id,
    customerName: customer.name,
    issueDate: spec.issueDate,
    dueDate: dueDateFrom(spec.issueDate, customer.paymentTermId),
    currency: "EGP",
    paymentTermId: customer.paymentTermId,
    lines,
    delivery,
    taxPercent: spec.taxPercent ?? 14,
    otherTaxEnabled: spec.otherTaxEnabled ?? false,
    otherTaxName: "Other tax",
    otherTaxPercent: spec.otherTaxPercent ?? 0,
    orderDiscount: totals.orderDiscount,
    orderDiscountPercent: totals.orderDiscountPercent,
    extraExpenses: 0,
    advancePayment: spec.advancePayment ?? 0,
    notes: spec.notes ?? "",
    status: spec.status,
    reviewStatus: spec.status === "draft" ? "NotSubmitted" : "Exempt",
    contentRevision: 1,
    version: spec.version,
    attention: customer.contactPerson ?? "",
    totals,
    documentLanguage: spec.documentLanguage ?? "en",
    createdByName: spec.createdByName ?? "Amgad Anwar",
    createdAt: issueDateTime,
    updatedAt,
  }
}
