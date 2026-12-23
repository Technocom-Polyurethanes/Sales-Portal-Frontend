import { useAsyncData } from "../../../lib/hooks/useAsyncData"
import { api } from "../../../lib/api/client"
import { cached } from "../../../lib/cache/queryCache"
import { todayIso } from "../../../lib/calculations/date"
import { customersApi } from "../../customers/api"
import type { Customer } from "../../customers/types"
import { productsApi } from "../../products/api"
import type { Product } from "../../products/types"
import { settingsApi } from "../../settings/api"
import type {
  BankAccount,
  CompanySettings,
  PackageType,
  PaymentTerm,
} from "../../settings/types"
import { offersApi } from "../api"

export type BuilderCatalog = {
  customers: Customer[]
  products: Product[]
  packageTypes: PackageType[]
  paymentTerms: PaymentTerm[]
  company: CompanySettings
  banks: BankAccount[]
  sequence: number
  /** Suggested reference for the initial preview (year = issue date year). */
  suggestedReference?: string
  /** No document of this kind exists yet: the only time the user may choose the starting number. */
  isFirstDocument: boolean
  workspaceSettings?: Record<string, unknown>
}

export function useBuilderCatalog() {
  return useAsyncData<BuilderCatalog>(async () => {
    try {
      // Customers, materials and settings are cached by their own api modules, so starting
      // another offer only asks the server for the next sequence number.
      const bootstrap: any = await cached("catalog:bootstrap", ["catalog"], () =>
        api.get<any>("/catalog/bootstrap").catch(() => api.get<any>("/settings/bootstrap")),
      )
      const today = todayIso()
      const [customers, products, sequence] = await Promise.all([
        customersApi.list().catch(() => []),
        productsApi.list().catch(() => []),
        offersApi.nextSequence("Loc", today).catch(() => ({ sequence: 1, reference: "", isFirstDocument: false })),
      ])

      const isFirstDocument = sequence.isFirstDocument === true
      return {
        customers: Array.isArray(customers) ? customers : [],
        products: Array.isArray(products) ? products : [],
        packageTypes:
          bootstrap.packageTypes ??
          bootstrap.packageTypesList ??
          bootstrap.packagingTypes ??
          [],
        paymentTerms: bootstrap.paymentTerms ?? [],
        company: bootstrap.companySettings ?? bootstrap.company ?? {},
        banks: bootstrap.bankAccounts ?? bootstrap.banks ?? [],
        sequence: sequence.sequence,
        suggestedReference: sequence.reference,
        isFirstDocument,
        workspaceSettings: bootstrap.workspaceSettings ?? bootstrap,
      }
    } catch {
      const today = todayIso()
      const [customers, products, settings, sequence] = await Promise.all([
        customersApi.list().catch(() => []),
        productsApi.list().catch(() => []),
        settingsApi.load().catch(() => ({} as any)),
        offersApi.nextSequence("Loc", today).catch(() => ({ sequence: 1, reference: "", isFirstDocument: false })),
      ])

      const isFirstDocument = sequence.isFirstDocument === true
      return {
        customers: Array.isArray(customers) ? customers : [],
        products: Array.isArray(products) ? products : [],
        packageTypes: settings?.packageTypes ?? [],
        paymentTerms: settings?.paymentTerms ?? [],
        company: settings?.company ?? {},
        banks: settings?.banks ?? [],
        sequence: sequence.sequence,
        suggestedReference: sequence.reference,
        isFirstDocument,
      }

    }
  }, [], {
    // Not "offers": a new offer elsewhere changes the next sequence number, and the reference of the
    // offer being built must not change under the user.
    live: ["customers", "materials", "catalog", "banks"],
  })
}
