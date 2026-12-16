import type { OfferUom } from "../../lib/calculations/uom"

/** Text of the printed offer. The layout is identical in both languages. */

export type OfferTemplate = {
  language: "en" | "ar"

  title: string

  billTo: string

  attention: string

  taxId: string

  reference: string

  date: string

  terms: string

  validity: string

  dueDate: string

  item: string

  quantity: string

  rate: string

  amount: string

  packaging: string

  subtotal: string

  discount: string

  tax: string

  otherTax: string

  itemsTotalLabel: string

  amountInWords: string

  deliveryTotalLabel: string

  schedule: string

  batch: string

  deliveryDate: string

  packages: string

  totalWeight: string

  bankDetails: string

  bank: string

  branch: string

  accountNumber: string

  swift: string

  iban: string

  currency: string

  notes: string

  /** Heading of the free delivery text. */

  delivery: string

  deliveryPlace: string

  termsAndConditionsHeading: string

  /** The terms and conditions printed on every offer. They are fixed, an offer cannot change them. */

  termsAndConditions: string[]

  /** Added to the terms of a price-per-kg-only offer. */

  taxExcluded: string
}

/** Everything the document needs, already calculated by the feature layer. */

export type OfferDocumentLine = {
  productId?: string

  name: string

  code: string

  category: string

  packagingSummary: string

  quantityKg: number

  /** Unit the line is billed in; old documents normalize to kilograms. */

  uom: OfferUom

  /** Billed quantity in `uom`, not the physical weight. */

  quantity: number

  ratePerKg: number

  amount: number
}

export type OfferDocumentAllocation = {
  label: string

  productId?: string

  materialName?: string

  packages: number

  weightKg: number

  packageTypeName?: string
}

export type OfferDocumentBatch = {
  batchNumber: number

  date: string

  weekday: string

  allocations: OfferDocumentAllocation[]

  totalPackages: number

  totalWeightKg: number
}

export type OfferDocumentData = {
  companyName: string

  companyNameAr: string

  tagline: string

  taglineAr: string

  formCode: string

  customerName: string

  customerNameAr?: string

  customerAddress: string

  customerAddressAr?: string

  customerCity?: string

  customerCityAr?: string

  attention: string

  attentionAr?: string

  taxId?: string

  reference: string

  issueDate: string

  dueDate: string

  paymentTerm: string

  /** Extra payment conditions (2-4 lines), printed under the payment term. */

  paymentTermsText?: string

  /** Missing means batches. */

  deliveryMode?: "batches" | "text"

  /** Free delivery wording, printed instead of the schedule when the mode is text. */

  deliveryText?: string

  /** Where the goods are handed over. Empty hides the block. */

  deliveryPlace?: string

  /** Days the offer stays valid, 0 or missing hides the validity row. */

  validityDays?: number

  /** Day the offer expires (ISO). */

  expiryDate?: string

  currency: string

  lines: OfferDocumentLine[]

  subtotal: number

  /** Order discount percentage applied to the subtotal. */

  orderDiscountPercent: number

  orderDiscount: number

  taxPercent: number

  taxAmount: number

  otherTaxEnabled: boolean

  otherTaxPercent: number

  otherTaxAmount: number

  total: number

  totalInWords: string

  delivery: OfferDocumentBatch[]

  banks: {
    bank: string

    branch: string

    accountNumber: string

    swift: string

    iban: string

    currency: string
  }[]

  notes: string

  /**
   * No packaging: the document omits item quantities, amounts, packaging sub-rows,
   * totals, and the batch delivery schedule. Payment terms, delivery details,
   * bank accounts, notes, and the tax-excluded clause remain visible.
   */

  priceOnly?: boolean
}
