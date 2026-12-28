import { useAsyncData } from "../../../lib/hooks/useAsyncData"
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
import type { Offer, OfferListItem, OfferSnapshotItem } from "../types"

export type OfferDetailsData = {
  offer: Offer
  versions: OfferListItem[]
  customer: Customer | undefined
  company: CompanySettings
  banks: BankAccount[]
  packageTypes: PackageType[]
  paymentTerms: PaymentTerm[]
  products: Product[]
}

function resolveLiveOffer(
  offer: Offer,
  customer: Customer | undefined,
  products: Product[],
  packageTypes: PackageType[],
): Offer {
  const productsById = new Map(products.map((product) => [product.id, product]))
  const packageTypesById = new Map(
    packageTypes.map((packageType) => [packageType.id, packageType]),
  )
  const snapshotByLineId = new Map<string, OfferSnapshotItem>()
  const snapshotByMaterialId = new Map<string, OfferSnapshotItem>()
  for (const item of offer.document?.items ?? []) {
    if (item.offerLineId && !snapshotByLineId.has(item.offerLineId)) {
      snapshotByLineId.set(item.offerLineId, item)
    }
    if (item.materialId && !snapshotByMaterialId.has(item.materialId)) {
      snapshotByMaterialId.set(item.materialId, item)
    }
  }

  return {
    ...offer,
    customerName: customer?.name ?? offer.customerName,
    lines: (offer.lines ?? []).map((line) => {
      const productId = line.productId ?? line.materialId ?? ""
      const product = productId ? productsById.get(productId) : undefined
      const snapshotItem =
        snapshotByLineId.get(line.id) ??
        (productId ? snapshotByMaterialId.get(productId) : undefined)
      const snapshotPackagingByTypeId = new Map<string, string>()
      for (const entry of snapshotItem?.packaging ?? []) {
        if (
          entry.packageTypeId &&
          entry.packageTypeName &&
          !snapshotPackagingByTypeId.has(entry.packageTypeId)
        ) {
          snapshotPackagingByTypeId.set(entry.packageTypeId, entry.packageTypeName)
        }
      }

      return {
        ...line,
        materialName:
          product?.name || line.materialName || snapshotItem?.materialName || "",
        materialCode:
          product?.code || line.materialCode || snapshotItem?.materialCode || "",
        category:
          product?.category || line.category || snapshotItem?.category || "",
        packaging: (line.packaging ?? []).map((row) => ({
          ...row,
          packageTypeName:
            packageTypesById.get(row.packageTypeId)?.name ||
            row.packageTypeName ||
            snapshotPackagingByTypeId.get(row.packageTypeId) ||
            "",
        })),
      }
    }),
  }
}

/** Loads an offer with its versions, customer and document settings. */
export function useOfferDetails(id: string | undefined) {
  return useAsyncData<OfferDetailsData>(async () => {
    if (!id) {
      throw new Error("Missing offer id")
    }
    const offer = await offersApi.get(id)

    const [versions, customer, settings, products] = await Promise.all([
      offersApi.versions(offer.id).catch(() => [] as OfferListItem[]),
      offer.customerId
        ? customersApi.get(offer.customerId).catch(() => undefined)
        : Promise.resolve(undefined),
      settingsApi.load().catch(() => ({
        company: {} as CompanySettings,
        banks: [] as BankAccount[],
        packageTypes: [] as PackageType[],
        paymentTerms: [] as PaymentTerm[],
      })),
      productsApi.list().catch(() => [] as Product[]),
    ])

    const packageTypes = settings.packageTypes ?? []
    const resolvedOffer = resolveLiveOffer(offer, customer, products, packageTypes)

    // Ensure versions are sorted newest first if not already
    const sortedVersions = [...versions].sort((a, b) => {
      const av = (a as any).version ?? 0
      const bv = (b as any).version ?? 0
      if (bv !== av) return bv - av
      const ad = (a as any).issueDate || (a as any).createdAt || ""
      const bd = (b as any).issueDate || (b as any).createdAt || ""
      return bd.localeCompare(ad)
    })

    return {
      offer: resolvedOffer,
      versions: sortedVersions,
      customer,
      company: settings.company ?? ({} as CompanySettings),
      banks: settings.banks ?? [],
      packageTypes,
      paymentTerms: settings.paymentTerms ?? [],
      products,
    }
  }, [id], { live: ["offers", "reviews", "customers", "materials", "catalog", "banks"] })
}
