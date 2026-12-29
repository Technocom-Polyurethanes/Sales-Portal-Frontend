import {
  buildDocumentReference,
  parseDocumentReference,
  referenceSequence,
  referenceYear,
  resolveInitials,
} from "../../lib/calculations/reference"
import type { AccountUser } from "../account/api"
import { draftId } from "./draft"
import {
  loadBuilderDraft,
  sanitizeRestoredDraft,
  type RestoreContext,
} from "./draftStorage"
import type { OfferDraft } from "./types"

/**
 * The draft the builder starts from. The reference is automatic (type / sequence / fixed year /
 * user initials), so it is rebuilt here; an existing reference keeps its own initials and year.
 */
export function prepareBuilderDraft(
  base: OfferDraft,
  sequence: number,
  user: AccountUser | undefined,
): OfferDraft {
  const existing = base.reference.trim() ? parseDocumentReference(base.reference) : null
  const draftSequence = base.reference.trim()
    ? (referenceSequence(base.reference) ?? sequence)
    : sequence
  const issueYear = Number.parseInt((base.issueDate ?? "").slice(0, 4), 10)
  const fallbackYear = Number.isFinite(issueYear) ? issueYear : new Date().getFullYear()
  // The year segment is fixed at creation. For an existing reference use its year; for a new draft
  // keep the stored sequenceYear (set when the draft was first created / year confirmed).
  const parsedYear = existing?.year || referenceYear(base.reference)
  // Legacy refs have no year segment (0): keep the draft's fixed year, or fall back to issue date year.
  const sequenceYear = parsedYear && parsedYear > 0 ? parsedYear : (base.sequenceYear || fallbackYear)
  const initials = existing?.initials ?? resolveInitials(user?.initials, user?.fullName ?? user?.name)

  return {
    ...base,
    sequence: draftSequence,
    sequenceYear,
    reference: buildDocumentReference(base.offerType, draftSequence, sequenceYear, initials),
    otherTaxPercent: base.otherTaxEnabled ? 1 : 0,
    // Older saved copies have no key; give them one so retrying a save stays safe.
    idempotencyKey: base.idempotencyKey ?? draftId("idem"),
  }
}

export type BuilderPersistence = RestoreContext & {
  /** Storage slot of this builder (see builderDraftKey). */
  key: string
  /** A new version of an existing offer: its reference comes from the source and is kept. */
  isRevision: boolean
  /** Editing an existing saved draft in place: keeps its reference without bumping version. */
  isEditing?: boolean
  /** Only the very first document of this kind lets the user choose the starting sequence number. */
  sequenceEditable: boolean
}

export type RestoredBuilder = {
  draft: OfferDraft
  step: number
  savedAt: number
}

/**
 * The saved copy of this builder, prepared like a fresh draft, or undefined when there is none.
 *
 * The sequence is global and another user may have taken the saved number meanwhile, so a new
 * offer always continues from the current suggestion; only the first offer keeps the number the
 * user chose. A revision keeps the reference it was derived from.
 */
export function restoreBuilderDraft(
  persistence: BuilderPersistence,
  currentSequence: number,
  user: AccountUser | undefined,
): RestoredBuilder | undefined {
  const stored = loadBuilderDraft(persistence.key)
  if (!stored) return undefined

  const clean = sanitizeRestoredDraft(stored.draft, persistence)

  if (persistence.isRevision || persistence.isEditing) {
    return {
      draft: prepareBuilderDraft(clean, currentSequence, user),
      step: stored.step,
      savedAt: stored.savedAt,
    }
  }

  const sequence =
    persistence.sequenceEditable && clean.sequence > 0
      ? clean.sequence
      : currentSequence
  return {
    draft: prepareBuilderDraft({ ...clean, reference: "" }, sequence, user),
    step: stored.step,
    savedAt: stored.savedAt,
  }
}
