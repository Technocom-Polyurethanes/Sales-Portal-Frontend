import type { ApiRequestOptions, Query, Transport } from "../lib/api/types"

import { ApiError } from "../lib/api/types"

import { roleCan, type Permission } from "../features/account/permissions"

import {
  buildDocumentReference,
  referenceSequence,
  referenceYear,
  resolveInitials,
} from "../lib/calculations/reference"

import {
  totalPackages,
  totalQuantityKg,
} from "../lib/calculations/packaging"

import { billedQuantity, normalizeUom } from "../lib/calculations/uom"

import { queryCustomers, queryMaterials } from "../lib/api/lookup"

import type {
  Offer,
  OfferListItem,
  OfferStatus,
} from "../features/offers/types"

import type { Customer } from "../features/customers/types"

import type { Product } from "../features/products/types"

import type { BankAccount } from "../features/settings/types"

import {
  db,
  findCustomer,
  findOffer,
  isFirstOffer,
  nextOfferSequence,
  offerRootCreatedAt,
  offerVersions,
  sessionAccount,
  updateOfferStatus,
  buildNextCustomerCode,
  buildNextProductCode,
} from "./db"

import { commit, history, preview, template } from "./import"

import {
  cancelJob,
  getJob,
  listJobs,
  queueImportCommit,
  retryJob,
} from "./jobs"

import { userRoutes } from "./users"
import {
  invalidateOfferReviewOnEdit,
  offerReviewFields,
  reviewRoutes,
  type MockOfferMeta,
} from "./reviews"

import { auditRoutes } from "./audit"
import { systemRoutes } from "./system"
import { chatRoutes } from "./chat"

import type { ImportSource } from "../features/import/types"

function removeOfferChains(ids: string[]) {
  const versionIds = new Set(
    ids.flatMap((id) => offerVersions(id).map((version) => version.id)),
  )
  db.offers = db.offers.filter((offer) => !versionIds.has(offer.id))
  db.documentReviews = db.documentReviews.filter(
    (review) => !versionIds.has(review.documentId),
  )
}

/** Offer to the list-row shape the real API returns. */

function toListItem(offer: Offer): OfferListItem {
  const review = offerReviewFields(offer)
  return {
    id: offer.id,

    reference: offer.reference,

    serialNumber: referenceSequence(offer.reference) ?? 0,

    version: offer.version,

    customerId: offer.customerId,

    customerName: findCustomer(offer.customerId)?.name ?? offer.customerName,

    customerNameAr: null,

    issueDate: offer.issueDate,

    dueDate: offer.dueDate,

    currency: offer.currency,

    status: offer.status,

    ...review,

    total: offer.totals.total,

    createdByName: offer.createdByName ?? null,

    createdAt: offer.createdAt,

    rootCreatedAt: offerRootCreatedAt(offer.id) ?? offer.createdAt,

    updatedAt: offer.updatedAt ?? offer.createdAt,

    lastModifiedByName: offer.updatedByName ?? offer.createdByName ?? null,

    lastModifiedAt: offer.updatedAt ?? offer.createdAt,
  }
}

const LATENCY_MS = 120

const pageOf = (query: Query) =>
  query.page || query.pageSize
    ? {
        page: Math.max(1, Number(query.page ?? 1)),

        pageSize: Math.max(1, Number(query.pageSize ?? 20)),
      }
    : null

const assertCan = (permission: Permission) => {
  if (!roleCan(sessionAccount().role, permission)) {
    throw new ApiError("You do not have permission to do that.", 403)
  }
}

function removeFrom<T extends { id: string }>(
  items: T[],

  id: string,

  label: string,
) {
  const index = items.findIndex((item) => item.id === id)

  if (index < 0) throw new ApiError(`${label} not found`, 404)

  items.splice(index, 1)
}

export type RouteContext = {
  params: string[]

  query: Query

  body: unknown
}

export type Route = {
  method: string

  segments: string[]

  handle: (context: RouteContext) => unknown
}

const routes: Route[] = [
  {
    method: "GET",

    segments: ["import", "templates", ":type"],

    handle: ({ params }) => template(params[0] as ImportSource),
  },

  {
    method: "POST",

    segments: ["import", ":type", "preview"],

    handle: ({ params, body }) => preview(params[0] as ImportSource, body),
  },

  {
    method: "POST",

    segments: ["import", ":id", "commit"],

    handle: ({ params, query }) =>
      query.async === true
        ? queueImportCommit(params[0])
        : commit(params[0]),
  },

  {
    method: "GET",

    segments: ["import", "history"],

    handle: ({ query }) =>
      history(Number(query.page ?? 1), Number(query.pageSize ?? 10)),
  },

  {
    method: "GET",

    segments: ["jobs"],

    handle: ({ query }) => listJobs(Number(query.limit ?? 20)),
  },

  {
    method: "GET",

    segments: ["jobs", ":id"],

    handle: ({ params }) => getJob(params[0]),
  },

  {
    method: "POST",

    segments: ["jobs", ":id", "cancel"],

    handle: ({ params }) => cancelJob(params[0]),
  },

  {
    method: "POST",

    segments: ["jobs", ":id", "retry"],

    handle: ({ params }) => retryJob(params[0]),
  },

  {
    method: "GET",

    segments: ["customers", "next-code"],

    handle: () => ({
      code: buildNextCustomerCode(),
    }),
  },

  {
    method: "GET",

    segments: ["materials", "next-code"],

    handle: () => ({
      code: buildNextProductCode(),
    }),
  },

  {
    method: "GET",

    segments: ["customers"],

    handle: ({ query }) => {
      const search = String(query.search ?? "")

      const page = pageOf(query)

      if (!page) {
        return queryCustomers(db.customers, {
          search,

          page: 1,

          pageSize: Math.max(1, db.customers.length),
        }).items
      }

      return queryCustomers(db.customers, { search, ...page })
    },
  },

  {
    method: "POST",

    segments: ["catalog", "payment-terms"],

    handle: ({ body }) => {
      const input = body as any

      if (!input?.label?.trim() || !input?.labelAr?.trim()) {
        throw new ApiError("Payment term names are required.", 400)
      }

      const term = {
        id: `term-${Date.now()}`,

        code: `custom-${Date.now()}`,

        label: input.label.trim(),

        labelAr: input.labelAr.trim(),

        days: Number(input.days) || 0,

        isActive: true,

        conditions: input.conditions || null,

        conditionsAr: input.conditionsAr || null,
      }

      db.paymentTerms.push(term)

      return term
    },
  },

  {
    method: "POST",

    segments: ["customers"],

    handle: ({ body }) => {
      const input = body as any

      const code = input.customerCode ?? input.code

      if (code && db.customers.some((c) => (c.customerCode ?? c.code) === code)) {
        throw new ApiError(`Customer code ${code} already exists.`, 409)
      }

      const customer: Customer = {
        id: `cust-${Date.now()}`,

        code: input.customerCode ?? input.code ?? "",

        customerCode: input.customerCode ?? input.code ?? "",

        erpNextId: input.erpNextId,

        name: input.name ?? "",

        nameAr: input.nameAr,

        contactPerson: input.contactPerson ?? "",

        contactPersonAr: input.contactPersonAr,

        email: input.email ?? "",

        phone: input.phone ?? "",

        city: input.city ?? "",

        cityAr: input.cityAr,

        address: input.address ?? "",

        addressAr: input.addressAr,

        taxId: input.taxId,

        paymentTermId: input.defaultPaymentTermId ?? input.paymentTermId ?? "",

        offersCount: 0,

        totalValue: 0,
      }

      db.customers.unshift(customer)

      return customer
    },
  },

  {
    method: "PUT",

    segments: ["customers", ":id"],

    handle: ({ params, body }) => {
      const customer = findCustomer(params[0])

      if (!customer) throw new ApiError("Customer not found", 404)

      const input = body as any

      const code = input.customerCode ?? input.code

      if (code) {
        customer.code = code

        customer.customerCode = code
      }

      customer.name = input.name ?? customer.name

      customer.nameAr = input.nameAr ?? customer.nameAr

      customer.erpNextId = input.erpNextId ?? customer.erpNextId

      customer.contactPerson = input.contactPerson ?? customer.contactPerson

      customer.contactPersonAr =
        input.contactPersonAr ?? customer.contactPersonAr

      customer.email = input.email ?? customer.email

      customer.phone = input.phone ?? customer.phone

      customer.city = input.city ?? customer.city

      customer.cityAr = input.cityAr ?? customer.cityAr

      customer.address = input.address ?? customer.address

      customer.addressAr = input.addressAr ?? customer.addressAr

      customer.taxId = input.taxId ?? customer.taxId

      customer.paymentTermId =
        input.defaultPaymentTermId ??
        input.paymentTermId ??
        customer.paymentTermId

      return customer
    },
  },

  {
    method: "DELETE",

    segments: ["customers", ":id"],

    handle: ({ params }) => {
      assertCan("catalog.delete")

      removeOfferChains(
        db.offers
          .filter((offer) => offer.customerId === params[0])
          .map((offer) => offer.id),
      )
      removeFrom(db.customers, params[0], "Customer")
    },
  },

  {
    method: "GET",

    segments: ["customers", ":id"],

    handle: ({ params }) => {
      const customer = findCustomer(params[0])

      if (!customer) throw new ApiError("Customer not found", 404)

      return customer
    },
  },

  {
    method: "GET",

    segments: ["customers", ":id", "offers"],

    handle: ({ params, query }) => {
      const page = pageOf(query) ?? { page: 1, pageSize: 20 }

      const offers = db.offers

        .filter((offer) => offer.customerId === params[0])

        .map(toListItem)

      return {
        items: offers.slice(
          (page.page - 1) * page.pageSize,

          page.page * page.pageSize,
        ),

        page: page.page,

        pageSize: page.pageSize,

        totalCount: offers.length,

        totalPages: Math.max(1, Math.ceil(offers.length / page.pageSize)),
      }
    },
  },

  {
    method: "DELETE",

    segments: ["materials", ":id"],

    handle: ({ params }) => {
      assertCan("catalog.delete")

      removeOfferChains(
        db.offers
          .filter((offer) =>
            offer.lines.some((line) => line.productId === params[0]),
          )
          .map((offer) => offer.id),
      )
      removeFrom(db.products, params[0], "Material")
    },
  },

  {
    method: "GET",

    segments: ["materials"],

    handle: ({ query }) => listProducts(query),
  },

  {
    method: "GET",

    segments: ["products"],

    handle: ({ query }) => listProducts(query),
  },

  {
    method: "POST",

    segments: ["materials"],

    handle: ({ body }) => createProduct(body),
  },

  {
    method: "PUT",

    segments: ["materials", ":id"],

    handle: ({ params, body }) => updateProduct(params[0], body),
  },

  {
    method: "GET",

    segments: ["offers"],

    handle: ({ query }) => {
      const status = query.status ? String(query.status) : undefined
      const reviewStatus = query.reviewStatus
        ? String(query.reviewStatus)
        : undefined

      const search = String(query.search ?? "").toLowerCase()

      const page = Math.max(1, Number(query.page ?? 1))

      const pageSize = Math.max(1, Number(query.pageSize ?? 20))

      const latestOnly = String(query.latestOnly ?? "").toLowerCase() === "true"

      const sortBy = String(query.sortBy ?? "")

      const sortDir = String(query.sortDir ?? "desc")

      let matches = db.offers.filter((offer) => {
        const matchesStatus =
          !status || status === "all" || offer.status === status
        const matchesReviewStatus =
          !reviewStatus ||
          offerReviewFields(offer).reviewStatus === reviewStatus

        const matchesSearch =
          !search ||
          `${offer.reference} ${offer.customerName}`

            .toLowerCase()

            .includes(search)

        return matchesStatus && matchesReviewStatus && matchesSearch
      })

      if (latestOnly) {
        const latestByRoot = new Map<string, Offer>()
        for (const offer of matches) {
          const versions = offerVersions(offer.id)
          const latest = versions[versions.length - 1]
          const rootId = latest.id
          const existing = latestByRoot.get(rootId)
          if (!existing || (latest.updatedAt ?? latest.createdAt) > (existing.updatedAt ?? existing.createdAt)) {
            latestByRoot.set(rootId, latest)
          }
        }
        matches = Array.from(latestByRoot.values())
      }

      if (sortBy) {
        matches.sort((a, b) => {
          if (sortBy === "serialNumber" || sortBy === "sequence") {
            const yearOfOffer = (offer: Offer) =>
              referenceYear(offer.reference) ||
              offer.sequenceYear ||
              Number.parseInt((offer.issueDate ?? "").slice(0, 4), 10) ||
              0
            const cmpYear = yearOfOffer(a) - yearOfOffer(b)
            if (cmpYear !== 0) return sortDir === "asc" ? cmpYear : -cmpYear
            const cmpSeq =
              (referenceSequence(a.reference) ?? 0) -
              (referenceSequence(b.reference) ?? 0)
            if (cmpSeq !== 0) return sortDir === "asc" ? cmpSeq : -cmpSeq
            const cmpVer = a.version - b.version
            return sortDir === "asc" ? cmpVer : -cmpVer
          }
          const readField = (offer: Offer): string | number | undefined => {
            const value: unknown = Reflect.get(offer, sortBy)
            return typeof value === "string" || typeof value === "number"
              ? value
              : undefined
          }
          const aVal = readField(a)
          const bVal = readField(b)
          if (aVal === undefined && bVal === undefined) return 0
          if (aVal === undefined) return sortDir === "asc" ? 1 : -1
          if (bVal === undefined) return sortDir === "asc" ? -1 : 1
          const cmp = aVal < bVal ? -1 : aVal > bVal ? 1 : 0
          return sortDir === "asc" ? cmp : -cmp
        })
      }

      // Same envelope the real API sends.

      return {
        items: matches

          .slice((page - 1) * pageSize, page * pageSize)

          .map(toListItem),

        page,

        pageSize,

        totalCount: matches.length,

        totalPages: Math.max(1, Math.ceil(matches.length / pageSize)),
      }
    },
  },

  {
    method: "GET",

    segments: ["offers", "next-sequence"],

    handle: ({ query }) => {
      const offerType =
        String(query.offerType ?? "Loc").toLowerCase() === "int" ? "Int" : "Loc"
      const issueDate = String(query.issueDate ?? "")
      const parsedYear = Number.parseInt(issueDate.slice(0, 4), 10)
      const year =
        Number.isFinite(parsedYear) && parsedYear >= 1900
          ? parsedYear
          : new Date().getFullYear()
      const suggestedSequence = nextOfferSequence(year)
      const account = sessionAccount()
      const initials = resolveInitials(account.initials, account.fullName)
      const first = isFirstOffer()
      return {
        suggestedSequence,
        suggestedReference: buildDocumentReference(
          offerType,
          suggestedSequence,
          year,
          initials,
        ),
        isFirstOffer: first,
        isFirstDocument: first,
      }
    },
  },

  {
    method: "GET",

    segments: ["offers", ":id", "versions"],

    handle: ({ params }) => {
      const offer = findOffer(params[0])

      if (!offer) throw new ApiError("Offer not found")

      return offerVersions(offer.id).map(toListItem)
    },
  },

  {
    method: "GET",

    segments: ["offers", ":id"],

    handle: ({ params }) => {
      const offer = findOffer(params[0])

      if (!offer) throw new ApiError("Offer not found")

      return {
        ...offer,
        ...offerReviewFields(offer),
        customerName: findCustomer(offer.customerId)?.name ?? offer.customerName,
        rootCreatedAt: offerRootCreatedAt(offer.id) ?? offer.createdAt,
      }
    },
  },

  {
    method: "POST",

    segments: ["offers"],

    handle: ({ body }) => {
      const offer = structuredClone(body) as Offer

      if (Array.isArray(offer.lines)) {
        try {
          offer.lines = offer.lines.map((line: any) => {
            const uom = normalizeUom(line.uom)
            const quantityKg = totalQuantityKg(line.packaging ?? [])
            const packages = totalPackages(line.packaging ?? [])
            return {
              ...line,
              uom,
              quantity: Number.isFinite(line.quantity)
                ? line.quantity
                : billedQuantity(uom, quantityKg, packages),
            }
          })
        } catch {
          throw new ApiError("Unsupported unit of measure", 400)
        }
      }

      const parent = offer.parentOfferId
        ? findOffer(offer.parentOfferId)
        : undefined
      if (offer.reference && !parent) {
        const exists = db.offers.some((o) => o.reference === offer.reference)

        if (exists) {
          throw new ApiError("Reference already exists", 409)
        }
      }
      if (parent) {
        offer.rootOfferId = parent.rootOfferId ?? parent.id
        offer.reference = parent.reference
      }

      offer.id = `offer-${Date.now()}`

      offer.createdAt = new Date().toISOString()

      const account = sessionAccount()
      offer.createdByName = account.fullName
      ;(offer as MockOfferMeta).createdByUserId = account.id
      offer.status = "draft"
      offer.reviewStatus = "NotSubmitted"
      offer.contentRevision = 1

      db.offers.unshift(offer)

      return { ...offer, ...offerReviewFields(offer) }
    },
  },

  {
    method: "PUT",

    segments: ["offers", ":id"],

    handle: ({ params, body }) => {
      assertCan("offers.write")

      const offer = findOffer(params[0])
      if (!offer) throw new ApiError("Offer not found", 404)

      const input = (body ?? {}) as Partial<Offer> & {
        override?: boolean
        overrideReason?: string
      }
      if (input.override && sessionAccount().role !== "Admin") {
        throw new ApiError("Admin override required.", 403, {
          code: "admin.override_required",
        })
      }
      if (offer.status !== "draft" && !input.override) {
        throw new ApiError("Only draft offers can be updated.", 409, {
          code: "status.locked",
        })
      }

      if (Array.isArray(input.lines)) {
        input.lines = input.lines.map((line: any) => {
          const uom = normalizeUom(line.uom)
          const quantityKg = totalQuantityKg(line.packaging ?? [])
          const packages = totalPackages(line.packaging ?? [])
          const qty = Number.isFinite(line.quantity)
            ? line.quantity
            : billedQuantity(uom, quantityKg, packages)
          const rate = Number(line.ratePerKg ?? 0)
          const disc = Number(line.discountPercent ?? 0)
          return {
            ...line,
            productId: line.productId ?? line.materialId,
            uom,
            quantityKg,
            quantity: qty,
            amount: Number.isFinite(line.amount)
              ? line.amount
              : qty * rate * (1 - disc / 100),
          }
        })
      }

      Object.assign(offer, input, {
        id: offer.id,
        status: offer.status,
        updatedAt: new Date().toISOString(),
        updatedByName: sessionAccount().fullName,
      })
      invalidateOfferReviewOnEdit(offer)

      return {
        ...offer,
        ...offerReviewFields(offer),
      }
    },
  },

  {
    method: "DELETE",

    segments: ["offers", ":id"],

    handle: ({ params }) => {
      assertCan("offers.delete")

      const versions = offerVersions(params[0])

      if (versions.length === 0) throw new ApiError("Offer not found", 404)

      removeOfferChains([params[0]])
    },
  },

  {
    method: "PATCH",

    segments: ["offers", ":id", "status"],

    handle: ({ params, body }) => {
      assertCan("offers.write")

      const payload = (body ?? {}) as {
        status: OfferStatus
        override?: boolean
        overrideReason?: string
      }
      const account = sessionAccount()
      if (payload.override && account.role !== "Admin") {
        throw new ApiError("Only administrators can override workflow locks.", 403, {
          code: "admin.override_required",
        })
      }

      const existing = findOffer(params[0])
      if (!existing) throw new ApiError("Offer not found", 404)

      if (payload.status === "issued" && existing.status !== "issued") {
        if ((!existing.lines || existing.lines.length === 0) && !payload.override) {
          throw new ApiError("At least one line is required to issue an offer.", 400, {
            errors: ["At least one line is required to issue an offer."],
          })
        }
        const rs = existing.reviewStatus ?? (existing.status === "draft" ? "NotSubmitted" : "Exempt")
        if (rs !== "Approved" && rs !== "Exempt" && !payload.override) {
          throw new ApiError("Offer must be approved before it can be issued.", 409, {
            code: "review.required",
          })
        }
      }

      const offer = updateOfferStatus(params[0], payload.status)

      if (!offer) throw new ApiError("Offer not found", 404)

      return {
        ...offer,
        ...offerReviewFields(offer),
      }
    },
  },

  {
    method: "GET",

    segments: ["banks"],

    handle: ({ query }) => {
      const search = String(query.search ?? "").toLowerCase()

      const page = pageOf(query) ?? { page: 1, pageSize: 20 }

      const matches = db.banks

        .filter((bank) =>
          `${bank.bank} ${bank.branch} ${bank.accountNumber}`

            .toLowerCase()

            .includes(search),
        )

        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))

      return {
        items: matches.slice(
          (page.page - 1) * page.pageSize,

          page.page * page.pageSize,
        ),

        page: page.page,

        pageSize: page.pageSize,

        totalCount: matches.length,

        totalPages: Math.max(1, Math.ceil(matches.length / page.pageSize)),
      }
    },
  },

  {
    method: "POST",

    segments: ["banks"],

    handle: ({ body }) => {
      const input = body as Partial<BankAccount>

      const bank: BankAccount = {
        ...input,

        id: `bank-${Date.now()}`,

        bank: input.bank ?? "",

        branch: input.branch ?? "",

        accountNumber: input.accountNumber ?? "",

        swift: input.swift ?? "",

        iban: input.iban ?? "",

        currency: input.currency || "EGP",

        sortOrder:
          input.sortOrder && input.sortOrder > 0
            ? input.sortOrder
            : db.banks.reduce(
                (max, item) => Math.max(max, item.sortOrder ?? 0),

                0,
              ) + 1,

        isActive: input.isActive ?? true,
      }

      db.banks.push(bank)

      return bank
    },
  },

  {
    method: "PUT",

    segments: ["banks", ":id"],

    handle: ({ params, body }) => {
      const bank = db.banks.find((item) => item.id === params[0])

      if (!bank) throw new ApiError("Bank account not found", 404)

      Object.assign(bank, body, { id: bank.id })

      return bank
    },
  },

  {
    method: "DELETE",

    segments: ["banks", ":id"],

    handle: ({ params }) => {
      assertCan("catalog.delete")

      removeFrom(db.banks, params[0], "Bank account")
    },
  },

  {
    method: "GET",

    segments: ["settings", "banks"],

    handle: () => db.banks,
  },

  {
    method: "GET",

    segments: ["package-types"],

    handle: () => db.packageTypes,
  },

  {
    method: "GET",

    segments: ["company"],

    handle: () => db.company,
  },

  {
    method: "GET",

    segments: ["catalog", "bootstrap"],

    handle: () => ({
      paymentTerms: db.paymentTerms,

      packageTypes: db.packageTypes,

      bankAccounts: db.banks,

      companySettings: db.company,

      workspaceSettings: {
        defaultCurrency: "EGP",

        defaultTaxPercent: 14,
      },
    }),
  },

  {
    method: "GET",

    segments: ["settings"],

    handle: () => ({
      company: db.company,

      banks: db.banks,

      packageTypes: db.packageTypes,

      reminders: { remindBeforeExpiry: true, daysBeforeExpiry: 3 },

      defaultCurrency: "EGP",

      defaultTaxPercent: 14,

      defaultPaymentTermId: "bank-transfer-purchase-order",
    }),
  },

  {
    method: "GET",

    segments: ["users", "me"],

    handle: () => db.currentUser,
  },

  {
    method: "POST",

    segments: ["auth", "login"],

    handle: () => ({ token: "mock-token", user: sessionAccount() }),
  },

  {
    method: "GET",

    segments: ["auth", "me"],

    handle: () => sessionAccount(),
  },

  ...userRoutes,
  ...reviewRoutes,
  ...auditRoutes,
  ...systemRoutes,
  ...chatRoutes,
]

function listProducts(query: Query) {
  const search = String(query.search ?? "")

  const category = String(query.category ?? "")

  const isActive =
    query.isActive === undefined ? undefined : String(query.isActive) === "true"

  const page = pageOf(query)

  const matches = db.products.filter(
    (product) =>
      (!category || product.category === category) &&
      (isActive === undefined || (product.isActive ?? true) === isActive),
  )

  const result = queryMaterials(matches, {
    search,

    page: page?.page ?? 1,

    pageSize: page?.pageSize ?? Math.max(1, matches.length),
  })

  return page ? result : result.items
}

function createProduct(body: unknown): Product {
  const input = body as any

  const code = input.itemCode ?? input.code ?? ""

  if (code && db.products.some((p) => (p.itemCode ?? p.code) === code)) {
    throw new ApiError(`Material code ${code} already exists.`, 409)
  }

  const product: Product = {
    id: `prod-${Date.now()}`,

    code: input.itemCode ?? input.code ?? "",

    itemCode: input.itemCode ?? input.code ?? "",

    erpNextItemCode: input.erpNextItemCode,

    name: input.name ?? "",

    category: input.category ?? "",

    defaultPackageTypeId: input.defaultPackageTypeId ?? "",

    defaultWeightKg: input.defaultWeightKg ?? 0,

    referencePrice: input.referencePricePerKg ?? input.referencePrice ?? 0,

    uom: input.uom ?? "kg",

    isActive: input.isActive ?? true,

    specifications: input.specifications,
  }

  db.products.unshift(product)

  return product
}

function updateProduct(id: string, body: unknown): Product {
  const product = db.products.find((item) => item.id === id)

  if (!product) throw new ApiError("Material not found", 404)

  const input = body as any

  const code = input.itemCode ?? input.code

  if (code) {
    product.code = code

    product.itemCode = code
  }

  product.erpNextItemCode = input.erpNextItemCode ?? product.erpNextItemCode

  product.name = input.name ?? product.name

  product.category = input.category ?? product.category

  product.defaultPackageTypeId =
    input.defaultPackageTypeId ?? product.defaultPackageTypeId

  product.defaultWeightKg = input.defaultWeightKg ?? product.defaultWeightKg

  product.referencePrice =
    input.referencePricePerKg ?? input.referencePrice ?? product.referencePrice

  product.uom = input.uom ?? product.uom

  product.isActive = input.isActive ?? product.isActive

  product.specifications = input.specifications ?? product.specifications

  return product
}

type RouteMatch = {
  route: Route

  params: string[]
}

function matchRoute(method: string, segments: string[]): RouteMatch | null {
  for (const route of routes) {
    if (route.method !== method) continue

    if (route.segments.length !== segments.length) continue

    const params: string[] = []

    let matched = true

    for (let index = 0; index < route.segments.length; index += 1) {
      const pattern = route.segments[index]

      const value = segments[index]

      if (pattern.startsWith(":")) {
        params.push(value)

        continue
      }

      if (pattern !== value) {
        matched = false

        break
      }
    }

    if (matched) return { route, params }
  }

  return null
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Mock transport: resolves requests from the in-memory database. */

export const createMockTransport = (): Transport => {
  return async (path: string, options: ApiRequestOptions = {}) => {
    const upload =
      options.onProgress && options.body instanceof FormData
        ? options.body.get("file")
        : null

    if (upload instanceof File) {
      options.onProgress?.({ loaded: 0, total: upload.size })
    }

    await delay(LATENCY_MS)

    if (upload instanceof File) {
      options.onProgress?.({ loaded: upload.size, total: upload.size })
    }

    const method = options.method ?? "GET"

    const segments = path.split("/").filter(Boolean)

    const matched = matchRoute(method, segments)

    if (!matched) {
      throw new ApiError(`No mock route for ${method} ${path}`, 404)
    }

    return matched.route.handle({
      params: matched.params,

      query: options.query ?? {},

      body: options.body,
    })
  }
}
