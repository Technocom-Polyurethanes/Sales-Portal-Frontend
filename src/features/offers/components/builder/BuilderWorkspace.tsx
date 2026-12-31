import { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import Button from "../../../../components/ui/Button"
import Card from "../../../../components/ui/Card"
import Icon from "../../../../components/ui/Icon"
import { useToast } from "../../../../components/ui/ToastProvider"
import { useTranslation } from "../../../../i18n/I18nProvider"
import { ApiError } from "../../../../lib/api/types"
import { findPaymentTerm, nextPaymentTermsText, paymentTermLabel } from "../../paymentTerm"
import { settingsApi } from "../../../settings/api"
import { usePdfLanguage } from "../../../../pdf/PdfLanguageProvider"
import { normalizeRole } from "../../../account/permissions"
import { reviewsApi } from "../../../reviews/api"
import { formatReviewError } from "../../../reviews/errors"
import { offersApi } from "../../api"
import { banksForOffer } from "../../bankSelection"
import { buildDocumentData } from "../../document"
import { createEmptyDraft, draftToPayload } from "../../draft"
import { builderDraftKey } from "../../draftStorage"
import { useOfferBuilder } from "../../hooks/useOfferBuilder"
import { isUnconfirmedSave } from "../../saveError"
import type { AccountUser } from "../../../account/api"
import type { PaymentTerm } from "../../../settings/types"
import type { BuilderCatalog } from "../../hooks/useBuilderCatalog"
import { furthestOpenStep, SUMMARY_FIELD, validateAllSteps, type StepValidationContext} from "../../stepValidation"
import type { OfferDraft } from "../../types"
import BankAccountsStep from "./BankAccountsStep"
import BuilderStepper from "./BuilderStepper"
import ConfirmIssueDialog from "./ConfirmIssueDialog"
import LivePreview from "./LivePreview"
import RestoredNotice from "./RestoredNotice"
import StepBasics from "./StepBasics"
import StepDelivery from "./StepDelivery"
import StepNotes from "./StepNotes"
import StepPackaging from "./StepPackaging"
import StepTaxes from "./StepTaxes"

export type BuilderWorkspaceProps = {
  catalog: BuilderCatalog
  initialDraft?: OfferDraft
  version: number
  parentOfferId?: string
  editingOfferId?: string
  user?: AccountUser | undefined
}

/** The five step offer builder with its live document preview. */
export default function BuilderWorkspace({
  catalog,
  initialDraft,
  version,
  parentOfferId,
  editingOfferId,
  user,
}: BuilderWorkspaceProps) {
  const { t } = useTranslation()
  const { notify } = useToast()
  const navigate = useNavigate()
  const { language: defaultDocumentLanguage } = usePdfLanguage()
  const isAdmin = normalizeRole(user?.role) === "Admin"
  const [saving, setSaving] = useState<"draft" | "submit" | "issued" | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  // Terms created while building this offer; the catalogue lists them after the next load.
  const [createdTerms, setCreatedTerms] = useState<PaymentTerm[]>([])
  const paymentTerms = useMemo(
    () => [...catalog.paymentTerms, ...createdTerms.filter((term) => !catalog.paymentTerms.some((item) => item.id === term.id))],
    [catalog.paymentTerms, createdTerms],
  )
  const createPaymentTerm = async (term: Omit<PaymentTerm, "id" | "code">) => {
    const created = await settingsApi.paymentTerms.create(term)
    setCreatedTerms((current) => [...current, created])
    return created
  }
  const [error, setError] = useState<string | undefined>(undefined)

  // The form is kept in the browser until it is saved, one slot per user and source offer.
  const persistence = useMemo(
    () => ({
      key: builderDraftKey(
        user?.id,
        editingOfferId ? `edit-${editingOfferId}` : parentOfferId,
      ),
      isRevision: Boolean(editingOfferId ? version > 1 : parentOfferId),
      isEditing: Boolean(editingOfferId),
      sequenceEditable:
        catalog.isFirstDocument && !parentOfferId && !editingOfferId,
      customers: catalog.customers,
      banks: catalog.banks,
      paymentTerms: catalog.paymentTerms,
    }),
    [user?.id, parentOfferId, editingOfferId, version, catalog],
  )

  const controller = useOfferBuilder({
    sequence: catalog.sequence,
    packageTypes: catalog.packageTypes,
    customers: catalog.customers,
    user: user ?? undefined,
    persistence,
    initialDraft:
      initialDraft ??
      createEmptyDraft(
        {
          documentLanguage: defaultDocumentLanguage,
          paymentTermId: catalog.paymentTerms[0]?.id ?? "",
        },
        catalog.banks,
      ),
  })

  const { draft, calculations, serverCalculations } = controller

  const customer = catalog.customers.find(
    (item) => item.id === draft.customerId,
  )

  const documentData = useMemo(
    () => {
      return buildDocumentData(
        {
          reference: serverCalculations?.reference || calculations.reference,
          issueDate: draft.issueDate,
          dueDate: serverCalculations?.dueDate || calculations.dueDate,
          currency: draft.currency,
          paymentTermId: draft.paymentTermId,
          customerId: draft.customerId,
          attention: draft.attention,
          attentionAr: draft.attentionAr,
          validityDays: draft.validityDays,
          taxId: draft.taxId ?? "",
          lines: draft.lines.map((line: any, index) => ({
            productId: line.productId || line.materialId || "",
            materialName: line.materialName,
            materialCode: line.materialCode || "",
            category: line.category,
            packaging: line.packaging,
            quantityKg: calculations.lines[index]?.quantityKg ?? 0,
            uom: calculations.lines[index]?.uom ?? "kg",
            quantity: calculations.lines[index]?.quantity ?? 0,
            ratePerKg: line.ratePerKg,
            amount: calculations.lines[index]?.amount ?? 0,
          })),
          subtotal: calculations.subtotal,
          orderDiscountPercent: draft.orderDiscountPercent,
          orderDiscount: calculations.totals.orderDiscount,
          taxPercent: draft.taxPercent,
          taxAmount: calculations.totals.taxAmount,
          otherTaxEnabled: draft.otherTaxEnabled,
          otherTaxPercent: calculations.totals.otherTaxPercent,
          otherTaxAmount: calculations.totals.otherTaxAmount,
          total: calculations.totals.total,
          delivery: draft.delivery,
          deliveryMode: draft.deliveryMode,
          deliveryText: draft.deliveryText,
          deliveryPlace: draft.deliveryPlace,
          paymentTermsText: draft.paymentTermsText,
          notes: draft.notes,
        },
        {
          customer,
          company: catalog.company,
          banks: banksForOffer(catalog.banks, draft.bankAccountIds),
          packageTypes: catalog.packageTypes,
          language: draft.documentLanguage,
          paymentTermLabel: paymentTermLabel(
            findPaymentTerm(paymentTerms, draft.paymentTermId),
            draft.documentLanguage,
          ),
        },
      )
    },
    [calculations, serverCalculations, draft, customer, catalog, paymentTerms],
  )

  const steps = [
    { id: "basics", label: t("offers.builder.steps.basics") },
    { id: "packaging", label: t("offers.builder.steps.packaging") },
    { id: "taxes", label: t("offers.builder.steps.taxes") },
    { id: "delivery", label: t("offers.builder.steps.delivery") },
    { id: "notes", label: t("offers.builder.steps.notes") },
  ]

  // What each step still needs. The stepper and the Next button are gated on it.
  const validationContext = useMemo<StepValidationContext>(
    () => ({
      sequenceRequired: catalog.isFirstDocument && !parentOfferId,
      hasPaymentTerms: catalog.paymentTerms.length > 0,
      hasPackageTypes: catalog.packageTypes.length > 0,
      crossYearConflictYear: controller.crossYearConflict?.year ?? null,
    }),
    [
      catalog.isFirstDocument,
      catalog.paymentTerms,
      catalog.packageTypes,
      parentOfferId,
      controller.crossYearConflict?.year,
    ],
  )
  const crossYearBannerRef = useRef(false)
  useEffect(() => {
    if (!controller.crossYearConflict && crossYearBannerRef.current) {
      crossYearBannerRef.current = false
      setError(undefined)
    }
  }, [controller.crossYearConflict])

  const handleConfirmCrossYearOverride = (targetYear: number, sequence: number) => {
    crossYearBannerRef.current = false
    setError(undefined)
    controller.confirmCrossYearOverride(targetYear, sequence)
  }
  const issuesByStep = useMemo(
    () => validateAllSteps(draft, validationContext),
    [draft, validationContext],
  )
  const furthestStep = furthestOpenStep(issuesByStep)
  const stepComplete = issuesByStep.map((issues) => issues.length === 0)
  const allStepsComplete = stepComplete.every(Boolean)

  // A restored form can reopen on a step the stepper would still lock (a customer that no
  // longer exists, say), so it lands on the furthest step that is open instead.
  const stepChecked = useRef(false)
  useEffect(() => {
    if (stepChecked.current) return
    stepChecked.current = true
    if (controller.step > furthestStep) controller.setStep(furthestStep)
    // Only the step the form opened on matters, not later navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Errors only appear once the user tried to leave a step, then follow the edits live.
  const [revealed, setRevealed] = useState<number[]>([])
  const [focusRequest, setFocusRequest] = useState(0)
  const summaryRef = useRef<HTMLDivElement>(null)

  const reveal = (stepIndex: number) => {
    setRevealed((current) =>
      current.includes(stepIndex) ? current : [...current, stepIndex],
    )
    setFocusRequest((value) => value + 1)
  }

  const currentIssues = issuesByStep[controller.step] ?? []
  const showIssues = revealed.includes(controller.step)
  const fieldErrors: Record<string, string> = {}
  if (showIssues) {
    for (const issue of currentIssues) {
      if (issue.field !== SUMMARY_FIELD && !fieldErrors[issue.field]) {
        fieldErrors[issue.field] = t(issue.message, issue.params)
      }
    }
  }
  const summaryIssues = showIssues
    ? currentIssues.filter((issue) => issue.field === SUMMARY_FIELD)
    : []

  // Move the focus to the first thing that needs attention.
  useEffect(() => {
    if (focusRequest === 0) return
    const first = (issuesByStep[controller.step] ?? [])[0]
    if (!first) return
    const target =
      first.field === SUMMARY_FIELD
        ? summaryRef.current
        : document.getElementById(first.field)
    target?.focus()
    target?.scrollIntoView({ block: "center", behavior: "smooth" })
    // Only a new request moves the focus, not every edit of the draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest])

  const goToStep = (index: number) => {
    // Going back is always possible; going forward stops at the first incomplete step.
    if (index <= controller.step || index <= furthestStep) {
      controller.setStep(index)
    }
  }

  const goNext = () => {
    if (currentIssues.length > 0) {
      reveal(controller.step)
      return
    }
    controller.setStep(controller.step + 1)
  }

  // A draft only needs a customer, a material and a bank; issuing needs every step complete.
  const validate = (mode: "draft" | "issue"): boolean => {
    for (let index = 0; index < issuesByStep.length; index += 1) {
      const blocking =
        mode === "draft"
          ? issuesByStep[index].filter((issue) => issue.blocksDraft)
          : issuesByStep[index]
      if (blocking.length > 0) {
        controller.setStep(index)
        reveal(index)
        setError(undefined)
        return false
      }
    }
    setError(undefined)
    return true
  }

  // The API always creates a draft, so submitting for review or issuing is a second call on the saved offer.
  const save = async (mode: "draft" | "submit" | "issued") => {
    if (saving || !validate(mode === "draft" ? "draft" : "issue")) return

    setSaving(mode)
    let saved
    try {
      const payload = draftToPayload(draft, { version, parentOfferId })
      saved = editingOfferId
        ? await offersApi.update(editingOfferId, payload)
        : await offersApi.create(payload, draft.idempotencyKey)
    } catch (e) {
      // The draft stays in storage and keeps its Idempotency-Key, so saving again is safe.
      // A cross-year server refusal is shown on the date field (Admin may override).
      if (e instanceof ApiError && e.status === 400 && /year|cross/i.test(e.message ?? "")) {
        const nextYear = Number.parseInt((draft.issueDate ?? "").slice(0, 4), 10)
        if (Number.isFinite(nextYear) && nextYear !== draft.sequenceYear) {
          controller.setStep(0)
          controller.flagCrossYearConflict(nextYear)
          crossYearBannerRef.current = true
          setError(t("offers.builder.validation.crossYearDate", { year: nextYear }))
          setSaving(null)
          return
        }
      }
      setError(
        isUnconfirmedSave(e)
          ? t("offers.builder.saveUnconfirmed")
          : apiMessage(e, t("common.somethingWrong")),
      )
      setSaving(null)
      return
    }

    // The offer exists now: the temporary copy must not come back as "unsaved work".
    controller.saved.discard()

    if (mode === "submit") {
      try {
        await reviewsApi.submitOffer(saved.id, saved.contentRevision ?? 1)
        notify(t("offers.builder.submitted"))
      } catch (submitError) {
        notify(
          formatReviewError(submitError, t("offers.builder.submitFailed")),
          "warning",
        )
      }
    } else if (mode === "issued") {
      try {
        await offersApi.setStatus(saved.id, "issued", { override: true })
        notify(t("offers.builder.issued"))
      } catch {
        notify(t("offers.builder.issueFailed"), "warning")
      }
    } else {
      notify(t("offers.builder.draftSaved"))
    }
    navigate(`/offers/${saved.id}`)
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="no-print space-y-4">
        {controller.saved.restoredAt !== undefined && (
          <RestoredNotice
            savedAt={controller.saved.restoredAt}
            onStartOver={controller.saved.startOver}
            onDismiss={controller.saved.dismissNotice}
          />
        )}

        <BuilderStepper
          steps={steps}
          current={controller.step}
          furthest={furthestStep}
          complete={stepComplete}
          onChange={goToStep}
          label={t("offers.builder.stepsLabel")}
          lockedHint={t("offers.builder.stepLocked")}
        />

        <p className="sr-only" aria-live="polite">
          {controller.step + 1} / {steps.length} · {steps[controller.step]?.label}
        </p>

        {error && (
          <p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
            {error}
          </p>
        )}

        <Card title={steps[controller.step]?.label}>
          {summaryIssues.length > 0 && (
            <div
              ref={summaryRef}
              role="alert"
              tabIndex={-1}
              className="mb-4 rounded-md border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger focus:outline-none"
            >
              <p className="font-medium">
                {t("offers.builder.validation.summaryTitle")}
              </p>
              <ul className="mt-1 list-disc space-y-0.5 ps-5 text-sm">
                {summaryIssues.map((issue, index) => (
                  <li key={`${issue.message}-${index}`}>
                    {t(issue.message, issue.params)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {controller.step === 0 && (
            <StepBasics
              draft={draft}
              customers={catalog.customers}
              paymentTerms={paymentTerms}
              onCreatePaymentTerm={createPaymentTerm}
              dueDate={serverCalculations?.dueDate || calculations.dueDate}
              onChange={controller.setDraft}
              errors={fieldErrors}
              nextSequence={catalog.sequence}
              showSequence={catalog.isFirstDocument && !parentOfferId}
              crossYearConflict={controller.crossYearConflict}
              onConfirmCrossYearOverride={handleConfirmCrossYearOverride}
            />
          )}

          {controller.step === 1 && (
            <StepPackaging
              controller={controller}
              products={catalog.products}
              packageTypes={catalog.packageTypes}
            />
          )}

          {controller.step === 2 && (
            <StepTaxes
              draft={draft}
              totals={calculations.totals}
              onChange={controller.setDraft}
            />
          )}

          {controller.step === 3 && (
            <StepDelivery
              onChange={controller.setDraft}
              errors={fieldErrors}
              customer={customer}
              draft={draft}
              calculations={calculations}
              packageTypes={catalog.packageTypes}
              onAddBatch={controller.addBatch}
              onRemoveBatch={controller.removeBatch}
              onUpdateBatch={controller.updateBatch}
              onSetAllocation={controller.setAllocation}
            />
          )}

          {controller.step === 4 && (
            <div className="space-y-4">
              <BankAccountsStep
                banks={catalog.banks}
                selected={draft.bankAccountIds}
                onChange={(bankAccountIds) =>
                  controller.setDraft({ bankAccountIds })
                }
              />
              <StepNotes
                notes={draft.notes}
                onChange={(notes) => controller.setDraft({ notes })}
              />
            </div>
          )}
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="secondary"
            disabled={controller.step === 0}
            onClick={() => controller.setStep(controller.step - 1)}
          >
            {t("common.previous")}
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => void save("draft")}
              loading={saving === "draft"}
              disabled={saving !== null}
            >
              {t("offers.builder.saveDraft")}
            </Button>

            {controller.step < steps.length - 1 ? (
              <>
                {allStepsComplete && (
                  <Button
                    variant="secondary"
                    loading={saving === "submit"}
                    disabled={saving !== null}
                    onClick={() => void save("submit")}
                  >
                    {t("offers.builder.submitReview")}
                  </Button>
                )}
                <Button variant="primary" onClick={goNext}>
                  {t("common.next")}
                </Button>
              </>
            ) : isAdmin ? (
              <>
                <Button
                  variant="secondary"
                  loading={saving === "submit"}
                  disabled={saving !== null}
                  onClick={() => void save("submit")}
                >
                  {t("offers.builder.submitReview")}
                </Button>
                <Button
                  variant="primary"
                  icon={<Icon name="check" size={16} />}
                  disabled={saving !== null}
                  onClick={() => {
                    if (validate("issue")) setReviewOpen(true)
                  }}
                >
                  {t("offers.builder.saveIssue")}
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                icon={<Icon name="check" size={16} />}
                loading={saving === "submit"}
                disabled={saving !== null}
                onClick={() => void save("submit")}
              >
                {t("offers.builder.submitReview")}
              </Button>
            )}
          </div>
        </div>
      </div>

      <LivePreview
        data={documentData}
        language={draft.documentLanguage}
        onLanguageChange={(documentLanguage) =>
          controller.setDraft({
            documentLanguage,
            paymentTermsText: nextPaymentTermsText({
              current: draft.paymentTermsText,
              previousTerm: findPaymentTerm(paymentTerms, draft.paymentTermId),
              previousLanguage: draft.documentLanguage,
              nextTerm: findPaymentTerm(paymentTerms, draft.paymentTermId),
              nextLanguage: documentLanguage,
            }),
          })
        }
      />

      <ConfirmIssueDialog
        open={reviewOpen}
        reference={serverCalculations?.reference || calculations.reference}
        customerName={customer?.name ?? ""}
        issueDate={draft.issueDate}
        dueDate={serverCalculations?.dueDate || calculations.dueDate}
        totals={calculations.totals}
        otherTaxEnabled={draft.otherTaxEnabled}
        currency={draft.currency}
        documentLanguage={draft.documentLanguage}
        saving={saving === "issued"}
        onClose={() => setReviewOpen(false)}
        onConfirm={() => void save("issued")}
      />
    </div>
  )
}

function apiMessage(e: unknown, fallback: string): string {
  if (!(e instanceof ApiError)) return fallback
  const list = Array.isArray(e.errors) ? e.errors.join(" ") : ""
  return [e.message, list].filter(Boolean).join(" ")
}
