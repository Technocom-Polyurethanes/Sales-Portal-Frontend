import { useEffect, useState } from "react"

import Button from "../../../components/ui/Button"
import Dialog from "../../../components/ui/Dialog"
import { useTranslation } from "../../../i18n/I18nProvider"
import type { ReviewDecision } from "../types"

export type ReviewActionDialogProps = {
  open: boolean
  decision: ReviewDecision | null
  saving: boolean
  onConfirm: (note?: string) => void
  onClose: () => void
}

export default function ReviewActionDialog({
  open,
  decision,
  saving,
  onConfirm,
  onClose,
}: ReviewActionDialogProps) {
  const { t } = useTranslation()
  const [note, setNote] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    if (open) {
      setNote("")
      setError("")
    }
  }, [open, decision])

  if (!decision) return null

  const noteRequired = decision === "RequestChanges" || decision === "Revoke"
  const title =
    decision === "Approve"
      ? t("reviews.dialog.approveTitle")
      : decision === "RequestChanges"
        ? t("reviews.dialog.requestChangesTitle")
        : t("reviews.dialog.revokeTitle")

  const handleSubmit = () => {
    const trimmed = note.trim()
    if (noteRequired && !trimmed) {
      setError(t("reviews.dialog.noteRequiredError"))
      return
    }
    onConfirm(trimmed || undefined)
  }

  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t("common.cancel")}
          </Button>
          <Button
            variant={decision === "Approve" ? "primary" : "danger"}
            loading={saving}
            onClick={handleSubmit}
          >
            {decision === "Approve"
              ? t("reviews.actions.approve")
              : decision === "RequestChanges"
                ? t("reviews.actions.requestChanges")
                : t("reviews.actions.revoke")}
          </Button>
        </>
      }
    >
      <div className="space-y-2">
        <label
          htmlFor="review-decision-note"
          className="block text-xs font-medium text-ink"
        >
          {t("reviews.dialog.noteLabel")}
        </label>
        <p className="text-xs text-muted">
          {noteRequired
            ? t("reviews.dialog.noteRequiredHint")
            : t("reviews.dialog.noteOptionalHint")}
        </p>
        <textarea
          id="review-decision-note"
          rows={3}
          maxLength={1000}
          value={note}
          onChange={(event) => {
            setNote(event.target.value)
            if (error) setError("")
          }}
          placeholder={t("reviews.dialog.notePlaceholder")}
          className="w-full rounded-md border border-line bg-page px-3 py-2 text-sm text-ink focus:border-focus focus:outline-none"
        />
        {error ? (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  )
}
