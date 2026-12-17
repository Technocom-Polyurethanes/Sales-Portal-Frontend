import { formatIsoDay, formatWeekday } from "../lib/formatters/date"

import { formatCurrencyLabel } from "../lib/formatters/currency"

import type { PackagingLine } from "../lib/calculations/packaging"

import {
  parseReference,
  referenceSequence,
} from "../lib/calculations/reference"

import { normalizeUom, type OfferUom } from "../lib/calculations/uom"

import type { Locale } from "../lib/formatters/locale"

import type { OfferDocumentData } from "./templates/types"

import type { DocumentLanguage } from "./PdfLanguageProvider"

const makeFormatter = (locale: Locale, minimumFractionDigits: number) =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits,

    maximumFractionDigits: 2,

    useGrouping: locale === "en-US",
  })

const NUMBER_FORMATTERS: Record<Locale, Intl.NumberFormat> = {
  "en-US": makeFormatter("en-US", 0),

  "ar-EG": makeFormatter("ar-EG", 0),
}

const MONEY_FORMATTERS: Record<Locale, Intl.NumberFormat> = {
  "en-US": makeFormatter("en-US", 2),

  "ar-EG": makeFormatter("ar-EG", 2),
}

/** Latin digits with up to two decimals; only the English document groups thousands. */

export function formatDocumentNumber(
  value: number,

  language: DocumentLanguage,
): string {
  const formatter = NUMBER_FORMATTERS[language === "ar" ? "ar-EG" : "en-US"]

  return formatter.format(Number.isFinite(value) ? value : 0)
}

/** Money always shows two decimals, so a whole amount still prints `.00`. */

export function formatDocumentMoney(
  value: number,

  language: DocumentLanguage,
): string {
  const formatter = MONEY_FORMATTERS[language === "ar" ? "ar-EG" : "en-US"]

  return formatter.format(Number.isFinite(value) ? value : 0)
}

/** `21/10/2026` in English, `2026/10/21` in Arabic. */

export function formatDocumentDate(
  value: string,

  language: DocumentLanguage,
): string {
  return formatIsoDay(value, language === "ar" ? "ar-EG" : "en-US")
}

/**
 * Offer validity as printed under the payment terms: the number of working
 * days and the day the offer expires, for example
 * `7 working days — until 14/12/2026`.
 */

export function formatDocumentValidity(
  days: number,

  expiryDate: string,

  language: DocumentLanguage,
): string {
  const until = formatDocumentDate(expiryDate, language)

  if (language === "ar") {
    const count =
      days === 1
        ? "يوم عمل واحد"
        : days === 2
          ? "يومان عمل"
          : days <= 10
            ? `${days} أيام عمل`
            : `${days} يوم عمل`

    return `${count} — حتى ${until}`
  }

  return `${days} working ${days === 1 ? "day" : "days"} — until ${until}`
}

/** Weekday name written in the language of the document. */

export function formatDocumentWeekday(
  value: string,

  language: DocumentLanguage,
): string {
  return formatWeekday(value, language === "ar" ? "ar-EG" : "en-US")
}

/**
 * Packaging summary of one material, for example
 * `10 Drums × 210 kg` or `10 براميل × 210 كجم`.
 */

export function formatPackagingSummaryDocument(
  rows: PackagingLine[],

  language: DocumentLanguage,
): string {
  const unit = language === "ar" ? "كجم" : "kg"

  return rows

    .map(
      (row) =>
        `${row.packages} ${row.packageTypeName} × ${row.weightPerPackageKg} ${unit}`,
    )

    .join(" + ")
}

const CATEGORY_NAMES_AR: Record<string, string> = {
  Polyol: "بوليول",

  MDI: "أيزو",

  Additive: "إضافي",

  Material: "خامة",

  System: "سيستم",
}

/** Material category written in the language of the document. */

export function translateCategory(
  name: string,

  language: DocumentLanguage,
): string {
  if (language !== "ar") return name

  return CATEGORY_NAMES_AR[name] ?? name
}

/** Unit label of a billed quantity, written in the language of the document. */

export function formatDocumentUom(
  uom: OfferUom | undefined,

  language: DocumentLanguage,
): string {
  const unit = normalizeUom(uom)

  const labels =
    language === "ar"
      ? { kg: "كجم", ton: "طن", unit: "وحدة" }
      : { kg: "kg", ton: "ton", unit: "units" }

  return labels[unit]
}

/**
 * Currency written in the language of the document. The English document
 * keeps the ISO code, the Arabic one uses the local abbreviation.
 */

export function formatDocumentCurrency(
  currency: string,

  language: DocumentLanguage,
): string {
  return formatCurrencyLabel(currency, language === "ar" ? "ar-EG" : "en-US")
}

function referenceSerialYear(reference: string, issueDate: string): string {
  const parsed = parseReference(reference)

  const sequence = parsed?.sequence ?? referenceSequence(reference)

  if (sequence === null) {
    return reference

      .trim()

      .replace(/[\\/:*?"<>|]+/g, "-")

      .replace(/\s+/g, " ")

      .trim()
  }

  const padded = String(sequence).padStart(4, "0")

  const year =
    parsed && parsed.year > 0
      ? parsed.year
      : /^\d{4}/.test(issueDate)
        ? Number.parseInt(issueDate.slice(0, 4), 10)
        : 0

  return year > 0 ? `${padded}-${year}` : padded
}

/** Browser print/Save-as-PDF filename (browser appends .pdf). */

export function formatPrintFilename(
  data: Pick<OfferDocumentData, "reference" | "issueDate">,

  language: DocumentLanguage,
): string {
  const code = referenceSerialYear(data.reference, data.issueDate)

  if (language === "ar") {
    return code ? `عرض اسعار رقم ${code}` : "عرض اسعار"
  }

  return code ? `Offer no. ${code}` : "Offer"
}
