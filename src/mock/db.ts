import { referenceSequence } from "../lib/calculations/reference"
import type { Customer } from "../features/customers/types"
import type { Offer, OfferStatus } from "../features/offers/types"
import type { Product } from "../features/products/types"
import type { UserRecord } from "../features/users/types"
import type {
  BankAccount,
  CompanySettings,
  PackageType,
  PaymentTerm,
  WorkspaceSettings,
} from "../features/settings/types"
import { accounts, type MockSession } from "./data/accounts"
import { banks, company } from "./data/company"
import { customers } from "./data/customers"
import { offers } from "./data/offers"
import { packageTypes } from "./data/packageTypes"
import { paymentTerms } from "./data/paymentTerms"
import { products } from "./data/products"
import { currentUser, workspaceUsers } from "./data/users"

const clone = <T>(value: T): T => structuredClone(value)

export type Database = {
  customers: Customer[]
  products: Product[]
  offers: Offer[]
  banks: BankAccount[]
  packageTypes: PackageType[]
  paymentTerms: PaymentTerm[]
  company: CompanySettings
  users: typeof workspaceUsers
  currentUser: typeof currentUser
  /** Sign-in accounts managed by the Users screen. */
  accounts: UserRecord[]
  session: MockSession
}

/** In-memory database seeded with the sample data of `src/mock/data`. */
export const db: Database = {
  customers: clone(customers),
  products: clone(products),
  offers: clone(offers),
  banks: clone(banks),
  packageTypes: clone(packageTypes),
  paymentTerms: clone(paymentTerms),
  company: clone(company),
  users: clone(workspaceUsers),
  currentUser: clone(currentUser),
  accounts: clone(accounts),
  session: { userId: "acct-admin" },
}

export function findCustomer(id: string): Customer | undefined {
  return db.customers.find((customer) => customer.id === id)
}

export function findOffer(id: string): Offer | undefined {
  return db.offers.find((offer) => offer.id === id)
}

export function updateOfferStatus(
  id: string,
  status: OfferStatus,
): Offer | undefined {
  const offer = findOffer(id)
  if (!offer) return undefined
  offer.status = status
  return offer
}

/** True while no offer exists, the only time the user may choose the starting number. */
export function isFirstOffer(): boolean {
  return db.offers.length === 0
}

/** The sequence the next issued offer will use. */
export function nextOfferSequence(): number {
  const sequences = db.offers.map((offer) => referenceSequence(offer.reference) ?? 0)

  return sequences.length > 0 ? Math.max(...sequences) + 1 : 1
}

/** The offer and every version created from it, oldest first. */
export function offerVersions(id: string): Offer[] {
  const offer = findOffer(id)
  if (!offer) return []

  let rootId = offer.id
  let current: Offer | undefined = offer
  while (current?.parentOfferId) {
    const parent: Offer | undefined = findOffer(current.parentOfferId)
    if (!parent) break
    rootId = parent.id
    current = parent
  }

  return db.offers
    .filter((item) => {
      let itemRootId = item.id
      let itemCurrent: Offer | undefined = item
      while (itemCurrent?.parentOfferId) {
        const parent: Offer | undefined = findOffer(itemCurrent.parentOfferId)
        if (!parent) break
        itemRootId = parent.id
        itemCurrent = parent
      }
      return itemRootId === rootId
    })
    .sort((left, right) => left.version - right.version)
}

/** When the first version of the offer was created, the same for every version of it. */
export function offerRootCreatedAt(id: string): string | undefined {
  return offerVersions(id)[0]?.createdAt
}

/** The account the mock API treats as signed in. */
export function sessionAccount(): UserRecord {
  return (
    db.accounts.find((account) => account.id === db.session.userId) ??
    db.accounts[0]
  )
}

/** Extracts the numeric sequence from a customer code like "100001". */
function customerSequence(code: string): number | null {
  const match = code.match(/^(\d+)$/)
  return match ? Number.parseInt(match[1], 10) : null
}

/** The next available customer code sequence (e.g., 100279 for 100279).
 * Follows the same logic as offers: finds the max sequence from existing
 * customers and returns max + 1. This handles deletions correctly. */
export function nextCustomerSequence(): number {
  const sequences = db.customers
    .map((c) => customerSequence(c.code ?? c.customerCode ?? ""))
    .filter((n): n is number => n !== null)

  return sequences.length > 0 ? Math.max(...sequences) + 1 : 100001
}

/** Builds the next customer code (e.g., "100279"). */
export function buildNextCustomerCode(): string {
  return String(nextCustomerSequence())
}

/** Extracts the numeric sequence from a product code like "100001". */
function productSequence(code: string): number | null {
  const match = code.match(/^(\d+)$/)
  return match ? Number.parseInt(match[1], 10) : null
}

/** The next available product code sequence (e.g., 100005).
 * Follows the same logic as customers/offers: finds the max sequence from existing
 * product codes and returns max + 1. */
export function nextProductSequence(): number {
  const sequences = db.products
    .map((p) => productSequence(p.code ?? p.itemCode ?? ""))
    .filter((n): n is number => n !== null)

  return sequences.length > 0 ? Math.max(...sequences) + 1 : 100001
}

/** Builds the next product code (e.g., "100005"). */
export function buildNextProductCode(): string {
  return String(nextProductSequence())
}
