import { useState } from "react"
import Button from "../../../../components/ui/Button"
import Field from "../../../../components/ui/Field"
import Icon from "../../../../components/ui/Icon"
import Input from "../../../../components/ui/Input"
import Select from "../../../../components/ui/Select"
import Textarea from "../../../../components/ui/Textarea"
import { useTranslation } from "../../../../i18n/I18nProvider"
import {
  expiryDateFrom,
  MAX_VALIDITY_DAYS,
  normalizeValidityDays,
} from "../../../../lib/calculations/validity"
import { formatCurrencyLabel } from "../../../../lib/formatters/currency"
import { formatIsoDay } from "../../../../lib/formatters/date"
import { localeForLanguage } from "../../../../lib/formatters/locale"
import { usePermissions } from "../../../account/hooks/usePermissions"
import PaymentTermDialog, { type NewPaymentTerm } from "./PaymentTermDialog"
import type { PaymentTerm } from "../../../settings/types"
import { findPaymentTerm, nextPaymentTermsText } from "../../paymentTerm"
import CustomerPickerModal from "../../../../components/pickers/CustomerPickerModal"
import type { Customer } from "../../../customers/types"
import type { TranslationKey } from "../../../../i18n/types"
import { TEXT_LIMITS, type OfferDraft } from "../../types"

export type StepBasicsProps = {
  draft: OfferDraft
  customers: Customer[]
  paymentTerms?: PaymentTerm[]
  /** Saves a custom payment term; without it the add button is hidden. */
  onCreatePaymentTerm?: (term: NewPaymentTerm) => Promise<PaymentTerm>
  dueDate: string
  onChange: (patch: Partial<OfferDraft>) => void
  /** Messages of the fields that failed validation, keyed by field id. */
  errors?: Record<string, string>
  /** The next free sequence: the first offer may start from it or from a higher number. */
  nextSequence?: number
  /** Only the very first offer shows the sequence input; later offers number themselves. */
  showSequence?: boolean
  /** Cross-year first-version draft conflict (server refuses / blocked locally). */
  crossYearConflict?: { year: number; suggestedSequence: number } | null
  /** Admin confirms moving the first-version draft to the new year with the server's next free number. */
  onConfirmCrossYearOverride?: (year: number, sequence: number) => void
}

const CURRENCIES = ["EGP", "USD", "EUR", "SAR", "AED"]

const OFFER_TYPES: { value: "Loc" | "Int"; labelKey: TranslationKey }[] = [
  { value: "Loc", labelKey: "offers.builder.basics.offerTypeLocal" },
  { value: "Int", labelKey: "offers.builder.basics.offerTypeInternational" },
]

/** Step 1: customer, offer type, contact, dates, currency and payment terms. */
export default function StepBasics({
  draft,
  customers,
  paymentTerms = [],
  onCreatePaymentTerm,
  onChange,
  errors = {},
  nextSequence = 1,
  showSequence = false,
  crossYearConflict,
  onConfirmCrossYearOverride,
}: StepBasicsProps) {
  const { t, language } = useTranslation()
  const { role } = usePermissions()
  const isAdmin = role === "Admin"
  const locale = localeForLanguage(language)
  const [open, setOpen] = useState(false)
  const [termDialogOpen, setTermDialogOpen] = useState(false)
  const currentTerm = findPaymentTerm(paymentTerms, draft.paymentTermId)
  const selected = customers.find((customer) => customer.id === draft.customerId)

  const selectTerm = (term: PaymentTerm, paymentTermId = term.id): Partial<OfferDraft> => ({
    paymentTermId,
    paymentTermsText: nextPaymentTermsText({
      current: draft.paymentTermsText,
      previousTerm: currentTerm,
      previousLanguage: draft.documentLanguage,
      nextTerm: term,
      nextLanguage: draft.documentLanguage,
    }),
  })

  // The attention field edits the name printed on the document language that
  // is selected: the Arabic name on the Arabic document, the English name on
  // the English one. Both come from the customer record and both stay editable.
  // When one language's field is empty, fall back to the other language's value
  // so the user's input persists across document language switches.
  const arabicDocument = draft.documentLanguage === "ar"
  const attentionValue = arabicDocument
    ? (draft.attentionAr ?? draft.attention ?? selected?.contactPersonAr ?? selected?.contactPerson ?? "")
    : (draft.attention ?? draft.attentionAr ?? "")
  const validityDays = normalizeValidityDays(draft.validityDays)
  const minSequence = Math.max(1, nextSequence)

  const customerLabel = selected
    ? language === "ar" && selected.nameAr
      ? selected.nameAr
      : selected.name
    : ""
  const customerCode = selected
    ? (selected.customerCode ?? selected.erpNextId ?? selected.code)
    : ""

  return (
    <div className="space-y-8">
      <section aria-labelledby="basics-customer-heading" className="space-y-4">
        <h3
          id="basics-customer-heading"
          className="text-xs font-semibold text-muted"
        >
          {t("offers.builder.basics.sectionCustomer")}
        </h3>

        <div className="grid items-start gap-x-4 gap-y-4 sm:grid-cols-2">
          <Field
            label={t("offers.builder.basics.customer")}
            htmlFor="offer-customer"
            error={errors["offer-customer"]}
            required
          >
            <button
              id="offer-customer"
              type="button"
              aria-haspopup="dialog"
              data-invalid={errors["offer-customer"] ? "true" : undefined}
              className="flex h-10 w-full items-center justify-between gap-2 rounded-md border border-line bg-surface px-3 text-start transition-colors hover:border-primary/50"
              onClick={() => setOpen(true)}
            >
              <span className="min-w-0 flex-1 truncate text-sm">
                {selected ? (
                  <>
                    <span className="font-medium text-ink">{customerLabel}</span>
                    {customerCode ? (
                      <span className="text-muted"> · {customerCode}</span>
                    ) : null}
                  </>
                ) : (
                  <span className="text-muted">
                    {t("offers.builder.basics.customerPlaceholder")}
                  </span>
                )}
              </span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                {selected ? t("offers.builder.basics.customerChange") : null}
                <Icon name="chevron" size={14} />
              </span>
            </button>
          </Field>
          <CustomerPickerModal
            open={open}
            customers={customers}
            onSelect={(customer) => {
              const nextTermId = customer.paymentTermId ?? draft.paymentTermId
              onChange({
                customerId: customer.id,
                attention: customer.contactPerson ?? "",
                attentionAr:
                  customer.contactPersonAr || customer.contactPerson || "",
                taxId: customer.taxId ?? "",
                ...selectTerm(findPaymentTerm(paymentTerms, nextTermId), nextTermId),
              })
              setOpen(false)
            }}
            onClose={() => setOpen(false)}
          />

          <div className="space-y-4">
            <Field
              label={t("offers.builder.basics.offerType")}
              htmlFor="offer-type"
            >
              <Select
                id="offer-type"
                value={draft.offerType}
                onChange={(event) =>
                  onChange({ offerType: event.target.value as "Loc" | "Int" })
                }
              >
                {OFFER_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {t(type.labelKey)}
                  </option>
                ))}
              </Select>
            </Field>

            {showSequence && (
              <Field
                label={t("offers.builder.basics.sequence")}
                htmlFor="offer-sequence"
                hint={t("offers.builder.basics.sequenceHint", { min: minSequence })}
                error={errors["offer-sequence"]}
                required
              >
                <Input
                  id="offer-sequence"
                  dir="ltr"
                  type="number"
                  inputMode="numeric"
                  min={minSequence}
                  step={1}
                  value={draft.sequence > 0 ? draft.sequence : ""}
                  onChange={(event) => {
                    const value = Math.floor(Number(event.target.value))
                    onChange({
                      sequence:
                        Number.isFinite(value) && value > 0 ? value : minSequence,
                    })
                  }}
                />
              </Field>
            )}
          </div>

          <Field
            label={`${t("offers.builder.basics.attention")} · ${
              arabicDocument ? t("common.arabic") : t("common.english")
            }`}
            htmlFor="offer-attention"
          >
            <Input
              id="offer-attention"
              dir={arabicDocument ? "rtl" : "ltr"}
              value={attentionValue}
              placeholder={t("offers.builder.basics.attentionPlaceholder")}
              onChange={(event) =>
                onChange(
                  arabicDocument
                    ? { attentionAr: event.target.value }
                    : { attention: event.target.value },
                )
              }
            />
          </Field>

          <Field
            label={
              language === "ar" ? "رقم التسجيل الضريبي" : "Tax Registration Number"
            }
            htmlFor="offer-tax-id"
          >
            <Input
              id="offer-tax-id"
              dir="ltr"
              value={draft.taxId ?? ""}
              onChange={(event) => onChange({ taxId: event.target.value })}
            />
          </Field>
        </div>
      </section>

      <section
        aria-labelledby="basics-terms-heading"
        className="space-y-4 border-t border-line-soft pt-6"
      >
        <h3
          id="basics-terms-heading"
          className="text-xs font-semibold text-muted"
        >
          {t("offers.builder.basics.sectionTerms")}
        </h3>

        <div className="grid items-start gap-x-4 gap-y-4 sm:grid-cols-2">

          {/* issue date */}
          <div className="space-y-2">
            <Field
              label={t("offers.builder.basics.issueDate")}
              htmlFor="offer-date"
              error={
                errors["offer-date"] ??
                (crossYearConflict
                  ? t("offers.builder.validation.crossYearDate", { year: crossYearConflict.year })
                  : undefined)
              }
              required
            >
              <Input
                id="offer-date"
                type="date"
                value={draft.issueDate}
                onChange={(event) => onChange({ issueDate: event.target.value })}
              />
            </Field>
            {crossYearConflict && isAdmin && onConfirmCrossYearOverride && (() => {
              const loadingNext = crossYearConflict.suggestedSequence <= 0
              const formattedSequence = String(crossYearConflict.suggestedSequence).padStart(4, "0")
              return (
                <div
                  role="region"
                  aria-label={t("offers.builder.validation.crossYearOverrideTitle", {
                    year: crossYearConflict.year,
                  })}
                  className="mt-2 space-y-2 rounded-md border border-warning/30 bg-accent-soft px-3 py-2.5 text-xs text-ink"
                >
                  <p>
                    {t("offers.builder.validation.crossYearAdminHint", {
                      year: crossYearConflict.year,
                    })}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p
                      aria-live="polite"
                      role={loadingNext ? "status" : undefined}
                      className="font-medium text-ink"
                    >
                      {loadingNext ? (
                        t("offers.builder.validation.crossYearNumberLoading", {
                          year: crossYearConflict.year,
                        })
                      ) : (
                        <>
                          {t("offers.builder.validation.crossYearNumber", {
                            year: crossYearConflict.year,
                          })}{" "}
                          <span dir="ltr" className="font-mono font-semibold tabular-nums">
                            {formattedSequence}
                          </span>
                        </>
                      )}
                    </p>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={loadingNext}
                      disabled={loadingNext}
                      aria-disabled={loadingNext}
                      onClick={() =>
                        onConfirmCrossYearOverride(
                          crossYearConflict.year,
                          crossYearConflict.suggestedSequence,
                        )
                      }
                    >
                      {t("offers.builder.validation.crossYearOverrideAction", {
                        year: crossYearConflict.year,
                      })}
                    </Button>
                  </div>
                </div>
              )
            })()}
          </div>

          {/* currency */}
          <Field
            label={t("common.currency")}
            htmlFor="offer-currency"
            error={errors["offer-currency"]}
            required
          >
            <Select
              id="offer-currency"
              value={draft.currency}
              onChange={(event) => onChange({ currency: event.target.value })}
            >
              {CURRENCIES.map((currency) => (
                <option key={currency} value={currency}>
                  {formatCurrencyLabel(currency, locale)}
                </option>
              ))}
            </Select>
          </Field>

          {/* payment term */}
          <Field
            label={t("offers.builder.basics.paymentTerm")}
            htmlFor="offer-term"
            hint={t("offers.builder.basics.paymentTermHint")}
            error={errors["offer-term"]}
            required={paymentTerms.length > 0}
          >
            <Select
              id="offer-term"
              value={draft.paymentTermId}
              onChange={(event) =>
                onChange(
                  selectTerm(
                    findPaymentTerm(paymentTerms, event.target.value),
                    event.target.value,
                  ),
                )
              }
            >
              {paymentTerms.map((term) => (
                <option key={term.id} value={term.id}>
                  {language === "ar" ? term.labelAr || term.label : term.label}
                </option>
              ))}
            </Select>
            {onCreatePaymentTerm && (
              <button
                type="button"
                className="mt-1 text-xs font-medium text-primary hover:underline"
                onClick={() => setTermDialogOpen(true)}
              >
                {t("offers.builder.basics.paymentTermAdd")}
              </button>
            )}
          </Field>

          {/* offer validity */}
          <Field
            label={t("offers.builder.basics.validity")}
            htmlFor="offer-validity"
            hint={
              validityDays > 0
                ? t("offers.builder.basics.validityExpires", {
                    date: formatIsoDay(
                      expiryDateFrom(draft.issueDate, validityDays),
                      locale,
                    ),
                    days: validityDays,
                  })
                : t("offers.builder.basics.validityHint")
            }
          >
            <Input
              id="offer-validity"
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_VALIDITY_DAYS}
              step={1}
              value={validityDays > 0 ? validityDays : ""}
              placeholder="7"
              onChange={(event) =>
                onChange({ validityDays: normalizeValidityDays(event.target.value) })
              }
            />
          </Field>

          <div className="sm:col-span-2">
            <Field
              label={t("offers.builder.basics.paymentTermsText")}
              htmlFor="offer-payment-terms-text"
              hint={t("offers.builder.basics.paymentTermsTextHint")}
            >
              <Textarea
                id="offer-payment-terms-text"
                rows={3}
                maxLength={TEXT_LIMITS.paymentTermsText}
                value={draft.paymentTermsText}
                placeholder={t("offers.builder.basics.paymentTermsTextPlaceholder")}
                onChange={(event) =>
                  onChange({ paymentTermsText: event.target.value })
                }
              />
            </Field>
          </div>
        </div>
      </section>
      {onCreatePaymentTerm && (
        <PaymentTermDialog
          open={termDialogOpen}
          onClose={() => setTermDialogOpen(false)}
          onCreate={onCreatePaymentTerm}
          onCreated={(term) => onChange(selectTerm(term))}
        />
      )}
    </div>
  )
}
