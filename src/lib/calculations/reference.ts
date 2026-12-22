export type OfferReferenceType = "Loc" | "Int"
export type DocumentReferenceType = OfferReferenceType | "PO-Loc" | "PO-Int"

/** Static company identifier printed in every reference. */
export const REFERENCE_COMPANY_CODE = "YL"

const REFERENCE_PATTERN =
  /^(?<type>Loc|Int|PO-Loc|PO-Int)\/(?<sequence>\d+)(?:-(?<year>\d{4}))?\/YL\/(?<initials>[A-Za-z0-9]+)$/i

export type ParsedReference = {
  type: DocumentReferenceType
  sequence: number
  /** 0 on legacy references that have no year segment. */
  year: number
  initials: string
}

function normalizeType(value: string): DocumentReferenceType {
  const lower = value.toLowerCase()
  if (lower === "loc") return "Loc"
  if (lower === "int") return "Int"
  if (lower === "po-loc") return "PO-Loc"
  return "PO-Int"
}

/**
 * Initials printed in the reference. Stored initials win (dots and spaces are
 * dropped so the reference stays valid), otherwise the first letters of the
 * full name are used. Mirrors `ReferenceRules.InitialsFrom` in the backend.
 */
export function resolveInitials(initials?: string, fullName?: string): string {
  const cleaned = (initials ?? "").replace(/[^\p{L}\p{N}]/gu, "").toUpperCase()
  if (cleaned) return cleaned

  const derived = (fullName ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("")

  return derived || "NA"
}

/**
 * Builds a document reference such as `Loc/0042-2026/YL/JD`.
 * The year segment is the document's fixed sequence year, not the issue date
 * and not the version number.
 */
export function buildDocumentReference(
  type: DocumentReferenceType,
  sequence: number,
  sequenceYear: number,
  initials: string,
): string {
  return `${type}/${String(sequence).padStart(4, "0")}-${sequenceYear}/${REFERENCE_COMPANY_CODE}/${initials.trim().toUpperCase()}`
}

/**
 * Builds an offer reference. Kept for compatibility; new code should pass the
 * fixed sequence year via `buildDocumentReference`.
 */
export function buildOfferReference(
  offerType: OfferReferenceType,
  sequence: number,
  initials: string,
  issueDateOrYear: string | number,
): string {
  const year =
    typeof issueDateOrYear === "number"
      ? issueDateOrYear
      : Number.parseInt(issueDateOrYear.slice(0, 4), 10)
  return buildDocumentReference(offerType, sequence, year, initials)
}

/** Reads the parts of a reference, or `null` when it cannot be parsed. */
export function parseDocumentReference(reference: string): ParsedReference | null {
  const match = REFERENCE_PATTERN.exec(reference.trim())
  if (!match?.groups) return null

  return {
    type: normalizeType(match.groups.type ?? ""),
    sequence: Number.parseInt(match.groups.sequence ?? "0", 10),
    year: match.groups.year ? Number.parseInt(match.groups.year, 10) : 0,
    initials: (match.groups.initials ?? "").toUpperCase(),
  }
}

/** Reads the parts of an offer reference, or `null` for a legacy one. */
export function parseReference(reference: string): (ParsedReference & { offerType: OfferReferenceType }) | null {
  const parsed = parseDocumentReference(reference)
  if (!parsed || (parsed.type !== "Loc" && parsed.type !== "Int")) return null
  return { ...parsed, offerType: parsed.type }
}

/**
 * Sequence of a stored reference. Legacy references such as `3089/OCT./YL/AA`
 * carry it as the first segment.
 */
export function referenceSequence(reference: string): number | null {
  const parsed = parseDocumentReference(reference)
  if (parsed) return parsed.sequence

  const first = Number.parseInt(reference.split("/")[0] ?? "", 10)
  return Number.isFinite(first) ? first : null
}

/** Year segment of a reference, or 0 when the legacy reference has none. */
export function referenceYear(reference: string): number {
  const parsed = parseDocumentReference(reference)
  if (parsed) return parsed.year

  // Legacy 0000/YYYY (or 0000/YYYY/...) still carries the year in its second segment.
  const segments = reference.trim().split("/").map((part) => part.trim())
  const first = Number.parseInt(segments[0] ?? "", 10)
  const second = Number.parseInt(segments[1] ?? "", 10)
  return Number.isFinite(first) &&
    Number.isFinite(second) &&
    second >= 1900 &&
    second <= 9999
    ? second
    : 0
}

/** The sequence used for the next issued document. */
export function nextReferenceSequence(sequence: number): number {
  return sequence + 1
}
