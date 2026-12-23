import { describe, expect, it } from "vitest"

import type { Customer } from "../customers/types"
import type { Product } from "../products/types"
import type { CompanySettings, PackageType } from "../settings/types"
import {
  buildDocumentData,
  offerToDocumentSource,
  type DocumentSource,
} from "./document"
import { mapOfferDetail } from "./mappers"

const company: CompanySettings = {
  name: "TECHNOCOM",
  nameAr: "تيكنوكوم",
  tagline: "Polyurethane Systems",
  taglineAr: "أنظمة البولي يوريثان",
  formCode: "F-01",
  referencePrefix: "YL",
  address: "Cairo",
  phone: "",
  email: "",
  logoWidthMm: 40,
  logoHeightMm: 12,
}

const customer: Customer = {
  id: "cust-1",
  code: "100001",
  name: "Live Customer",
  nameAr: "عميل حالي",
  contactPerson: "Nader William",
  email: "nader@example.com",
  phone: "",
  city: "Cairo",
  address: "Cairo",
  taxId: "999-888-777",
  paymentTermId: "bank-transfer-purchase-order",
  offersCount: 1,
  totalValue: 0,
}

const baseSource = (): DocumentSource => ({
  reference: "Loc/0001-2026/YL/AA",
  issueDate: "2026-12-03",
  dueDate: "2026-12-03",
  currency: "EGP",
  paymentTermId: "bank-transfer-purchase-order",
  customerId: "cust-1",
  taxId: "",
  lines: [
    {
      productId: "prod-1",
      materialName: "Polyol A",
      materialCode: "P-1",
      category: "Polyol",
      packaging: [
        {
          id: "row-1",
          packageTypeId: "type-1",
          packageTypeName: "Stale Drum",
          weightPerPackageKg: 210,
          packages: 2,
        },
      ],
      quantityKg: 420,
      uom: "kg",
      quantity: 420,
      ratePerKg: 10,
      amount: 4200,
    },
  ],
  subtotal: 4200,
  orderDiscountPercent: 0,
  orderDiscount: 0,
  taxPercent: 14,
  taxAmount: 588,
  otherTaxEnabled: false,
  otherTaxPercent: 0,
  otherTaxAmount: 0,
  total: 4788,
  delivery: [
    {
      id: "batch-1",
      batchNumber: 1,
      date: "2026-12-10",
      allocations: [
        {
          productId: "prod-1",
          packagingRowId: "row-1",
          packageTypeId: "type-1",
          packageTypeName: "Stale Drum",
          weightPerPackageKg: 210,
          packages: 2,
        },
      ],
    },
  ],
  deliveryMode: "batches",
  notes: "",
})

describe("offerToDocumentSource live precedence", () => {
  it("prefers live products and package types over line and snapshot copies", () => {
    const offer = mapOfferDetail({
      id: "offer-1",
      reference: "Loc/0001-2026/YL/AA",
      customerId: "cust-1",
      issueDate: "2026-12-03",
      dueDate: "2026-12-03",
      currency: "EGP",
      paymentTermId: "bank-transfer-purchase-order",
      documentLanguage: "En",
      lines: [
        {
          id: "line-1",
          materialId: "prod-1",
          materialName: "Stale Line Name",
          materialCode: "LINE-OLD",
          category: "Line Category",
          ratePerKg: 10,
          packaging: [
            {
              id: "row-1",
              packageTypeId: "type-1",
              packageTypeName: "Stale Drum",
              weightPerPackageKg: 210,
              packages: 2,
            },
          ],
        },
      ],
      document: {
        items: [
          {
            offerLineId: "line-1",
            materialId: "prod-1",
            materialName: "Stale Snapshot Name",
            materialCode: "SNAP-OLD",
            category: "Snapshot Category",
          },
        ],
      },
    })

    const products: Product[] = [
      {
        id: "prod-1",
        code: "LIVE-01",
        name: "Live Product Name",
        category: "Live Category",
        defaultPackageTypeId: "type-1",
        defaultWeightKg: 210,
        referencePrice: 10,
      },
    ]
    const packageTypes: PackageType[] = [
      {
        id: "type-1",
        name: "Live IBC Tote",
        nameAr: "حاوية IBC",
        defaultWeightKg: 1000,
        sizesKg: [1000],
      },
    ]

    const source = offerToDocumentSource(offer, { products, packageTypes })

    expect(source.lines[0].materialName).toBe("Live Product Name")
    expect(source.lines[0].materialCode).toBe("LIVE-01")
    expect(source.lines[0].category).toBe("Live Category")
    expect(source.lines[0].packaging[0].packageTypeName).toBe("Live IBC Tote")
  })

  it("falls back from line values to document snapshot values when catalogue entries are absent", () => {
    const offer = mapOfferDetail({
      id: "offer-1",
      reference: "Loc/0001-2026/YL/AA",
      customerId: "cust-1",
      issueDate: "2026-12-03",
      dueDate: "2026-12-03",
      currency: "EGP",
      paymentTermId: "bank-transfer-purchase-order",
      documentLanguage: "En",
      lines: [
        {
          id: "line-1",
          materialId: "prod-1",
          materialName: "Current Line Name",
          materialCode: "",
          category: "",
          ratePerKg: 10,
          packaging: [
            {
              id: "row-1",
              packageTypeId: "type-missing",
              packageTypeName: "Custom Pack",
              weightPerPackageKg: 50,
              packages: 1,
            },
          ],
        },
      ],
      document: {
        items: [
          {
            offerLineId: "line-1",
            materialId: "prod-1",
            materialName: "Snapshot Name",
            materialCode: "SNAP-01",
            category: "Iso",
          },
        ],
      },
    })

    const source = offerToDocumentSource(offer)

    expect(source.lines[0].materialName).toBe("Current Line Name")
    expect(source.lines[0].materialCode).toBe("SNAP-01")
    expect(source.lines[0].category).toBe("Iso")
    expect(source.lines[0].packaging[0].packageTypeName).toBe("Custom Pack")
  })
})

describe("buildDocumentData live precedence", () => {
  it("uses live English package type names for both lines and delivery allocations", () => {
    const packageTypes: PackageType[] = [
      {
        id: "type-1",
        name: "Live Barrel",
        nameAr: "برميل محدث",
        defaultWeightKg: 210,
        sizesKg: [210],
      },
    ]

    const data = buildDocumentData(baseSource(), {
      customer,
      company,
      banks: [],
      packageTypes,
      language: "en",
      paymentTermLabel: "Bank transfer",
    })

    expect(data.lines[0].packagingSummary).toContain("Live Barrel")
    expect(data.lines[0].packagingSummary).not.toContain("Stale Drum")
    expect(data.delivery[0].allocations[0].packageTypeName).toBe("Live Barrel")
  })

  it("uses live Arabic package type names (falling back to English live name) for both lines and delivery allocations", () => {
    const packageTypes: PackageType[] = [
      {
        id: "type-1",
        name: "Live Barrel",
        nameAr: "برميل محدث",
        defaultWeightKg: 210,
        sizesKg: [210],
      },
    ]

    const arabicData = buildDocumentData(baseSource(), {
      customer,
      company,
      banks: [],
      packageTypes,
      language: "ar",
      paymentTermLabel: "تحويل بنكي",
    })

    expect(arabicData.lines[0].packagingSummary).toContain("برميل محدث")
    expect(arabicData.delivery[0].allocations[0].packageTypeName).toBe("برميل محدث")

    const noArabicName = buildDocumentData(baseSource(), {
      customer,
      company,
      banks: [],
      packageTypes: [{ ...packageTypes[0], nameAr: "" }],
      language: "ar",
      paymentTermLabel: "تحويل بنكي",
    })

    expect(noArabicName.lines[0].packagingSummary).toContain("Live Barrel")
    expect(noArabicName.delivery[0].allocations[0].packageTypeName).toBe("Live Barrel")
  })

  it("falls back taxId to the live customer taxId unless the offer overrides it", () => {
    const fromCustomer = buildDocumentData(baseSource(), {
      customer,
      company,
      banks: [],
      packageTypes: [],
      language: "en",
      paymentTermLabel: "Bank transfer",
    })
    expect(fromCustomer.taxId).toBe("999-888-777")

    const overridden = buildDocumentData(
      { ...baseSource(), taxId: "111-222-333" },
      {
        customer,
        company,
        banks: [],
        packageTypes: [],
        language: "en",
        paymentTermLabel: "Bank transfer",
      },
    )
    expect(overridden.taxId).toBe("111-222-333")
  })
})
