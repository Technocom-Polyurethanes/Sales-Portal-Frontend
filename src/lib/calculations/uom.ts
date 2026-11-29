import { roundTo } from "./round"

/** Units a material line can be priced and billed in. */
export const OFFER_UOMS = ["kg", "ton", "unit"] as const

export type OfferUom = (typeof OFFER_UOMS)[number]

export function isUom(value: unknown): value is OfferUom {
  return (
    typeof value === "string" &&
    (OFFER_UOMS as readonly string[]).includes(value)
  )
}

/** Missing and empty units are legacy kilograms; anything else unknown is an error. */
export function normalizeUom(value: unknown): OfferUom {
  const text = typeof value === "string" ? value.trim().toLowerCase() : ""
  if (text === "") return "kg"
  if (!isUom(text)) throw new Error("Unsupported unit of measure")
  return text
}

/** Quantity the customer is billed for; weight stays physical kilograms. */
export function billedQuantity(
  uom: unknown,
  quantityKg: number,
  packages: number,
): number {
  switch (normalizeUom(uom)) {
    case "ton":
      return roundTo(quantityKg / 1000, 3)
    case "unit":
      return packages
    default:
      return quantityKg
  }
}
