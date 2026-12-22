import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { todayIso } from "../../../lib/calculations/date"
import {
  buildDocumentReference,
  parseDocumentReference,
  resolveInitials,
} from "../../../lib/calculations/reference"
import type { PackagingLine } from "../../../lib/calculations/packaging"
import type { Product } from "../../products/types"
import type { Customer } from "../../customers/types"
import type { PackageType } from "../../settings/types"
import {
  createDraftLine,
  createEmptyDraft,
  createPackagingRow,
  draftId,
  draftToPayload,
  reconcileDelivery,
} from "../draft"
import { offersApi, type NextSequenceResult } from "../api"
import {
  prepareBuilderDraft,
  restoreBuilderDraft,
  type BuilderPersistence,
} from "../builderInit"
import { calculateDraft, type DraftCalculations } from "../calculations"
import { useDraftPersistence } from "./useDraftPersistence"
import type { DeliveryBatch, OfferDraft, OfferDraftLine } from "../types"
import type { AccountUser } from "../../account/api"

export type ServerCalculations = {
  warnings: string[]
  validationErrors: string[]
  reference: string
  dueDate: string
}

export type OfferBuilderController = {
  draft: OfferDraft
  /** Instant, locally computed numbers. Always available, drives the UI. */
  calculations: DraftCalculations
  /** Latest response of the backend calculate endpoint, if any. */
  serverCalculations: ServerCalculations | null
  setDraft: (patch: Partial<OfferDraft>) => void
  setStep: (step: number) => void
  step: number
  addLine: (product: Product) => void
  removeLine: (lineId: string) => void
  updateLine: (lineId: string, patch: Partial<OfferDraftLine>) => void
  addPackaging: (lineId: string) => void
  removePackaging: (lineId: string, rowId: string) => void
  updatePackaging: (
    lineId: string,
    rowId: string,
    patch: Partial<PackagingLine>,
  ) => void
  addBatch: () => void
  removeBatch: (batchId: string) => void
  updateBatch: (batchId: string, patch: Partial<DeliveryBatch>) => void
  setAllocation: (
    batchId: string,
    productId: string,
    packages: number,
    packagingRowId?: string,
  ) => void
  recalculating: boolean
  calculateError: string | null
  /** A cross-year first-version date was refused (needs Admin override to move). */
  crossYearConflict: { year: number; suggestedSequence: number } | null
  /** Server refused a cross-year save; show the error on the date field. */
  flagCrossYearConflict: (year: number) => void
  /** Admin override: move the first-version draft to a new year using the server's next free number. */
  confirmCrossYearOverride: (year: number, sequence?: number) => void
  /** The temporary copy kept in the browser until the offer is saved. */
  saved: {
    /** When the restored copy was written; undefined when the builder started fresh. */
    restoredAt: number | undefined
    /** Throws the restored copy away and goes back to an empty form. */
    startOver: () => void
    /** Hides the "restored" notice and keeps the form as it is. */
    dismissNotice: () => void
    /** The offer was saved: stop keeping the copy and remove it. */
    discard: () => void
  }
}

export type UseOfferBuilderOptions = {
  initialDraft?: OfferDraft
  sequence: number
  packageTypes: PackageType[]
  customers: Customer[]
  user: AccountUser | undefined
  /** Keeps a temporary copy of the form in the browser; omit to keep nothing. */
  persistence?: BuilderPersistence
}

function yearOf(issueDate: string): number | null {
  const y = Number.parseInt((issueDate ?? "").slice(0, 4), 10)
  return Number.isFinite(y) && y >= 2000 ? y : null
}

/** State of the five step offer builder. */
export function useOfferBuilder({
  initialDraft,
  sequence,
  packageTypes,
  customers,
  user,
  persistence,
}: UseOfferBuilderOptions): OfferBuilderController {
  // Decided once, on the first render: a saved copy wins over the starting draft.
  const [initial] = useState(() => {
    const fresh = prepareBuilderDraft(initialDraft ?? createEmptyDraft(), sequence, user)
    return {
      fresh,
      freshJson: JSON.stringify(fresh),
      restored: persistence ? restoreBuilderDraft(persistence, sequence, user) : undefined,
    }
  })
  const [draft, setDraftState] = useState<OfferDraft>(
    initial.restored?.draft ?? initial.fresh,
  )
  const [step, setStep] = useState(initial.restored?.step ?? 0)
  const [restoredAt, setRestoredAt] = useState<number | undefined>(
    initial.restored?.savedAt,
  )
  const [serverCalculations, setServerCalculations] =
    useState<ServerCalculations | null>(null)
  const [recalculating, setRecalculating] = useState(false)
  const [calculateError, setCalculateError] = useState<string | null>(null)
  const [crossYearConflict, setCrossYearConflict] = useState<{
    year: number
    suggestedSequence: number
  } | null>(null)

  const calculations = useMemo(() => calculateDraft(draft), [draft])

  const keeper = useDraftPersistence({
    storageKey: persistence?.key,
    draft,
    step,
    isPristine: useCallback(
      (current: OfferDraft) => JSON.stringify(current) === initial.freshJson,
      [initial],
    ),
  })

  const saved = useMemo(
    () => ({
      restoredAt,
      startOver: () => {
        keeper.reset()
        setDraftState(initial.fresh)
        setStep(0)
        setRestoredAt(undefined)
        setCrossYearConflict(null)
      },
      dismissNotice: () => setRestoredAt(undefined),
      discard: keeper.discard,
    }),
    [restoredAt, keeper, initial],
  )

  const abortControllerRef = useRef<AbortController | null>(null)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const triggerCalculate = useCallback(() => {
    // Cancel previous in-flight request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    const requestController = new AbortController()
    abortControllerRef.current = requestController

    // Clear debounce timer
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }

    // Debounce 250ms
    debounceTimerRef.current = setTimeout(async () => {
      setRecalculating(true)
      setCalculateError(null)

      try {
        const payload = draftToPayload(draft, { version: 1 })

        const response = await offersApi.calculate(payload)

        // Ignore stale responses
        if (requestController.signal.aborted) {
          return
        }

        setServerCalculations({
          warnings: response.validationWarnings ?? [],
          validationErrors: response.validationErrors ?? [],
          reference: response.draft?.reference || draft.reference,
          dueDate: response.totals?.dueDate ?? "",
        })
      } catch (error: any) {
        if (error?.name === "AbortError") return
        setCalculateError(error?.message || "Failed to calculate offer")
      } finally {
        if (!requestController.signal.aborted) {
          setRecalculating(false)
        }
      }
    }, 250)
  }, [draft])

  // Trigger calculation when draft changes
  useEffect(() => {
    triggerCalculate()
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [triggerCalculate])

  const isRevision = persistence?.isRevision === true
  // A saved version 1 has a fixed sequence year; a fresh draft takes the year of its issue date.
  const isExistingFirstVersion = Boolean(initialDraft?.reference?.trim()) && !isRevision

  const applySequencePreview = useCallback(
    (res: NextSequenceResult, nextYear: number) => {
      setDraftState((current) => {
        // A revision must never consume a number or change its reference.
        if (isRevision) return current
        // On a fresh install the user's chosen starting number survives the refresh.
        const nextSeq =
          persistence?.sequenceEditable && current.sequence > 0 ? current.sequence : res.sequence
        const initials =
          parseDocumentReference(current.reference)?.initials ??
          resolveInitials(user?.initials, user?.fullName ?? user?.name)
        return {
          ...current,
          sequence: nextSeq,
          sequenceYear: nextYear,
          reference: buildDocumentReference(current.offerType, nextSeq, nextYear, initials),
        }
      })
    },
    [isRevision, persistence?.sequenceEditable, user],
  )

  // Refresh the suggested sequence when the offer type or the sequence year changes.
  // The catalog's suggestion is for a local offer in the current year, so a restored draft
  // of another type or year is refreshed on mount.
  const latestIssueDateRef = useRef(draft.issueDate)
  latestIssueDateRef.current = draft.issueDate
  const previewRequestIdRef = useRef(0)
  const lastPreviewKey = useRef(`Loc:${todayIso().slice(0, 4)}`)
  useEffect(() => {
    const requestId = ++previewRequestIdRef.current
    if (isRevision || isExistingFirstVersion) return
    const key = `${draft.offerType}:${draft.sequenceYear}`
    if (key === lastPreviewKey.current) return
    const issueDate =
      /^\d{4}-\d{2}-\d{2}$/.test(latestIssueDateRef.current) &&
      yearOf(latestIssueDateRef.current) === draft.sequenceYear
        ? latestIssueDateRef.current
        : `${draft.sequenceYear}-01-01`
    void offersApi
      .nextSequence(draft.offerType, issueDate)
      .then((res) => {
        if (previewRequestIdRef.current !== requestId) return
        lastPreviewKey.current = key
        applySequencePreview(res, yearOf(issueDate) ?? draft.sequenceYear)
      })
      .catch(() => {})
  }, [
    draft.offerType,
    draft.sequenceYear,
    isRevision,
    isExistingFirstVersion,
    applySequencePreview,
  ])

  // The Admin override needs the next free number of the new year.
  useEffect(() => {
    if (!crossYearConflict) return
    let cancelled = false
    void offersApi
      .nextSequence(draft.offerType, `${crossYearConflict.year}-01-01`)
      .then((res) => {
        if (!cancelled) {
          setCrossYearConflict((current) =>
            current?.year === crossYearConflict.year
              ? { ...current, suggestedSequence: res.sequence }
              : current,
          )
        }
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [crossYearConflict?.year, draft.offerType])

  const flagCrossYearConflict = useCallback((year: number) => {
    setCrossYearConflict({ year, suggestedSequence: 0 })
  }, [])

  const setDraft = useCallback(
    (patch: Partial<OfferDraft>) => {
      if (patch.issueDate !== undefined && !isRevision) {
        const nextYear = yearOf(patch.issueDate)
        if (nextYear !== null && nextYear !== draft.sequenceYear && isExistingFirstVersion) {
          // Version 1 keeps its year; the server refuses a cross-year save with 400.
          setCrossYearConflict({ year: nextYear, suggestedSequence: 0 })
        } else if (nextYear === draft.sequenceYear) {
          setCrossYearConflict(null)
        }
      }
      setDraftState((current) => {
        const next = { ...current, ...patch }

        // Selecting a customer prefills the attention with the contact person
        // of the customer record, unless the user already typed their own.
        if (
          patch.customerId &&
          patch.customerId !== current.customerId
        ) {
          const selected = customers.find(
            (item) => item.id === patch.customerId,
          )
          if (patch.attention === undefined && !next.attention) {
            next.attention = selected?.contactPerson ?? ""
          }
          if (patch.attentionAr === undefined && !next.attentionAr) {
            next.attentionAr =
              selected?.contactPersonAr || selected?.contactPerson || ""
          }
        }

        if (
          patch.taxId === undefined &&
          patch.customerId &&
          patch.customerId !== current.customerId
        ) {
          const selected = customers.find(
            (item) => item.id === patch.customerId,
          )
          if (current.taxId === undefined || current.taxId === "") {
            next.taxId = selected?.taxId ?? ""
          } else if (
            customers.find((item) => item.id === current.customerId)?.taxId ===
              current.taxId
          ) {
            next.taxId = selected?.taxId ?? ""
          }
        }

        if (
          (patch.offerType && patch.offerType !== current.offerType) ||
          (patch.sequence !== undefined && patch.sequence !== current.sequence) ||
          (patch.sequenceYear !== undefined && patch.sequenceYear !== current.sequenceYear)
        ) {
          // The reference follows the offer type, sequence and the fixed sequence year.
          // Initials stay those already in the reference, so an existing offer keeps its creator.
          const existing = parseDocumentReference(current.reference)
          next.reference = buildDocumentReference(
            next.offerType,
            next.sequence,
            next.sequenceYear,
            existing?.initials ?? resolveInitials(user?.initials, user?.fullName ?? user?.name),
          )
        }

        // A saved version 1 keeps its fixed sequence year; a fresh draft moves its
        // preview to the year of the chosen issue date.
        if (patch.issueDate !== undefined && !isRevision) {
          const nextYear = yearOf(next.issueDate)
          if (nextYear !== null && nextYear !== current.sequenceYear) {
            const targetYear = isExistingFirstVersion ? current.sequenceYear : nextYear
            next.sequenceYear = targetYear
            next.reference = buildDocumentReference(
              next.offerType,
              next.sequence,
              targetYear,
              parseDocumentReference(current.reference)?.initials
                ?? resolveInitials(user?.initials, user?.fullName ?? user?.name),
            )
          }
        }

        return next
      })
    },
    [customers, user, isRevision, isExistingFirstVersion, draft.sequenceYear],
  )

  const confirmCrossYearOverride = useCallback(
    (year: number, sequence?: number) => {
      if (isRevision) return
      const resolved = sequence ?? crossYearConflict?.suggestedSequence ?? 0
      if (!Number.isFinite(resolved) || resolved <= 0) return
      const nextSeq = Math.floor(resolved)
      setDraftState((current) => {
        const initials =
          parseDocumentReference(current.reference)?.initials ??
          resolveInitials(user?.initials, user?.fullName ?? user?.name)
        return {
          ...current,
          sequence: nextSeq,
          sequenceYear: year,
          reference: buildDocumentReference(
            current.offerType,
            nextSeq,
            year,
            initials,
          ),
        }
      })
      setCrossYearConflict(null)
    },
    [isRevision, user, crossYearConflict?.suggestedSequence],
  )

  const addLine = useCallback(
    (product: Product) => {
      setDraftState((current) => ({
        ...current,
        lines: [...current.lines, createDraftLine(product, packageTypes)],
      }))
    },
    [packageTypes],
  )

  const removeLine = useCallback((lineId: string) => {
    setDraftState((current) => {
      const lines = current.lines.filter((line) => line.id !== lineId)
      return {
        ...current,
        lines,
        delivery: reconcileDelivery(lines, current.delivery),
      }
    })
  }, [])

  const updateLine = useCallback(
    (lineId: string, patch: Partial<OfferDraftLine>) => {
      setDraftState((current) => {
        const lines = current.lines.map((line) =>
          line.id === lineId ? { ...line, ...patch } : line,
        )
        return {
          ...current,
          lines,
          delivery: reconcileDelivery(lines, current.delivery),
        }
      })
    },
    [],
  )

  const updatePackaging = useCallback(
    (lineId: string, rowId: string, patch: Partial<PackagingLine>) => {
      setDraftState((current) => {
        const lines = current.lines.map((line) =>
          line.id === lineId
            ? {
                ...line,
                packaging: line.packaging.map((row) =>
                  row.id === rowId ? { ...row, ...patch } : row,
                ),
              }
            : line,
        )
        return {
          ...current,
          lines,
          delivery: reconcileDelivery(lines, current.delivery),
        }
      })
    },
    [],
  )

  const addPackaging = useCallback(
    (lineId: string) => {
      const fallback = packageTypes[0]
      if (!fallback) return

      setDraftState((current) => {
        const lines = current.lines.map((line) =>
          line.id === lineId
            ? {
                ...line,
                packaging: [...line.packaging, createPackagingRow(fallback)],
              }
            : line,
        )
        return {
          ...current,
          lines,
          delivery: reconcileDelivery(lines, current.delivery),
        }
      })
    },
    [packageTypes],
  )

  const removePackaging = useCallback((lineId: string, rowId: string) => {
    setDraftState((current) => {
      const lines = current.lines.map((line) =>
        line.id === lineId
          ? {
              ...line,
              packaging: line.packaging.filter((row) => row.id !== rowId),
            }
          : line,
      )
      return {
        ...current,
        lines,
        delivery: reconcileDelivery(lines, current.delivery),
      }
    })
  }, [])

  const addBatch = useCallback(() => {
    setDraftState((current) => ({
      ...current,
      delivery: [
        ...current.delivery,
        {
          id: draftId("batch"),
          batchNumber: current.delivery.length + 1,
          date: current.issueDate,
          allocations: current.lines.flatMap((line) =>
            line.packaging.map((row) => ({
              productId: line.productId,
              packagingRowId: row.id,
              packageTypeId: row.packageTypeId,
              packageTypeName: row.packageTypeName,
              weightPerPackageKg: row.weightPerPackageKg,
              packages: 0,
            })),
          ),
        },
      ],
    }))
  }, [])

  const removeBatch = useCallback((batchId: string) => {
    setDraftState((current) => ({
      ...current,
      delivery: current.delivery
        .filter((batch) => batch.id !== batchId)
        .map((batch, index) => ({ ...batch, batchNumber: index + 1 })),
    }))
  }, [])

  const updateBatch = useCallback(
    (batchId: string, patch: Partial<DeliveryBatch>) => {
      setDraftState((current) => ({
        ...current,
        delivery: current.delivery.map((batch) =>
          batch.id === batchId ? { ...batch, ...patch } : batch,
        ),
      }))
    },
    [],
  )

  const setAllocation = useCallback(
    (
      batchId: string,
      productId: string,
      packages: number,
      packagingRowId?: string,
    ) => {
      setDraftState((current) => {
        const line = current.lines.find((item) => item.productId === productId)
        const row = packagingRowId
          ? line?.packaging.find((item) => item.id === packagingRowId)
          : line?.packaging[0]
        const ordered = row?.packages ?? 0
        const scheduledElsewhere = current.delivery.reduce(
          (sum, batch) =>
            batch.id === batchId
              ? sum
              : sum +
                (batch.allocations.find(
                  (allocation) =>
                    allocation.productId === productId &&
                    (packagingRowId
                      ? allocation.packagingRowId === packagingRowId
                      : !allocation.packagingRowId),
                )?.packages ?? 0),
          0,
        )
        const maxAllowed = Math.max(0, ordered - scheduledElsewhere)
        const safe = Number.isFinite(packages) ? packages : 0
        const next = Math.min(maxAllowed, Math.max(0, Math.floor(safe)))

        return {
          ...current,
          delivery: current.delivery.map((batch) => {
            if (batch.id !== batchId) return batch

            const allocations = batch.allocations.map((allocation) => {
              const match = packagingRowId
                ? allocation.packagingRowId === packagingRowId &&
                  allocation.productId === productId
                : allocation.productId === productId && !allocation.packagingRowId
              if (!match) return allocation
              return {
                ...allocation,
                productId,
                packagingRowId: packagingRowId ?? row?.id,
                packageTypeId: row?.packageTypeId ?? allocation.packageTypeId,
                packageTypeName: row?.packageTypeName ?? allocation.packageTypeName,
                weightPerPackageKg:
                  row?.weightPerPackageKg ?? allocation.weightPerPackageKg,
                packages: next,
              }
            })

            const hasMatch = allocations.some((allocation) => {
              const match = packagingRowId
                ? allocation.packagingRowId === packagingRowId &&
                  allocation.productId === productId
                : allocation.productId === productId && !allocation.packagingRowId
              return match
            })

            if (!hasMatch && row) {
              allocations.push({
                productId,
                packagingRowId: row.id,
                packageTypeId: row.packageTypeId,
                packageTypeName: row.packageTypeName,
                weightPerPackageKg: row.weightPerPackageKg,
                packages: next,
              })
            }

            return { ...batch, allocations }
          }),
        }
      })
    },
    [],
  )

  return {
    draft,
    calculations,
    serverCalculations,
    recalculating,
    calculateError,
    crossYearConflict,
    flagCrossYearConflict,
    confirmCrossYearOverride,
    setDraft,
    step,
    setStep,
    addLine,
    removeLine,
    updateLine,
    addPackaging,
    removePackaging,
    updatePackaging,
    addBatch,
    removeBatch,
    updateBatch,
    setAllocation,
    saved,
  }
}
