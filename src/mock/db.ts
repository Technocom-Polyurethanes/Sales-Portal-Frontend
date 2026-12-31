import { referenceSequence, referenceYear } from "../lib/calculations/reference"
import type { Customer } from "../features/customers/types"
import type { Offer, OfferStatus } from "../features/offers/types"
import type { Product } from "../features/products/types"
import type { DocumentReviewRecord } from "../features/reviews/types"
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
  documentReviews: DocumentReviewRecord[]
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
  documentReviews: [],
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

function offerSequenceYear(offer: Offer): number {
  return (
    referenceYear(offer.reference) ||
    offer.sequenceYear ||
    Number.parseInt((offer.issueDate ?? "").slice(0, 4), 10) ||
    0
  )
}

/** The sequence the next issued offer will use in the given year. */
export function nextOfferSequence(year: number = new Date().getFullYear()): number {
  const targetYear =
    Number.isFinite(year) && year > 0 ? year : new Date().getFullYear()
  const sequences = db.offers
    .filter((offer) => offerSequenceYear(offer) === targetYear)
    .map((offer) => referenceSequence(offer.reference) ?? 0)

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

/** Extracts the numeric sequence from a code like "100001". Non-numeric codes have none. */
function codeSequence(code: string): number | null {
  const match = code.match(/^(\d+)$/)
  return match ? Number.parseInt(match[1], 10) : null
}

/** The next code sequence: max existing numeric sequence + 1, or 100001 for the first.
 * Used by both customers and materials so the two stay in sync. */
export function nextSequence(codes: string[]): number {
  const sequences = codes
    .map(codeSequence)
    .filter((n): n is number => n !== null)

  return sequences.length > 0 ? Math.max(...sequences) + 1 : 100001
}

/** Builds the next customer code (e.g., "100279"). */
export function buildNextCustomerCode(): string {
  return String(
    nextSequence(db.customers.map((c) => c.code ?? c.customerCode ?? "")),
  )
}

/** Builds the next material code (e.g., "100005"). */
export function buildNextProductCode(): string {
  return String(
    nextSequence(db.products.map((p) => p.code ?? p.itemCode ?? "")),
  )
}
