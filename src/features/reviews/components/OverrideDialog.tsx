import { useEffect, useState } from "react"

import Button from "../../../components/ui/Button"
import Dialog from "../../../components/ui/Dialog"
import { useTranslation } from "../../../i18n/I18nProvider"

export type OverrideDialogProps = {
  open: boolean
  title: string
  description: string
  items?: string[]
  confirmLabel?: string
  variant?: "primary" | "danger"
  saving: boolean
  onConfirm: (reason?: string) => void
  onClose: () => void
}

/** Confirmation dialog for Admin workflow overrides with an optional audit reason. */
export default function OverrideDialog({
  open,
  title,
  description,
  items,
  confirmLabel,
  variant = "primary",
  saving,
  onConfirm,
  onClose,
}: OverrideDialogProps) {
  const { t } = useTranslation()
  const [reason, setReason] = useState("")

  useEffect(() => {
    if (open) setReason("")
  }, [open, title, description])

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
            variant={variant}
            loading={saving}
            onClick={() => onConfirm(reason.trim() || undefined)}
          >
            {confirmLabel ?? t("reviews.override.confirm")}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-ink">{description}</p>
        {items && items.length > 0 && (
          <ul className="list-disc space-y-1 ps-5 text-xs text-danger">
            {items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
        <div className="space-y-1.5">
          <label
            htmlFor="override-reason"
            className="block text-xs font-medium text-ink"
          >
            {t("reviews.override.reasonLabel")}
          </label>
          <textarea
            id="override-reason"
            rows={2}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={t("reviews.override.reasonPlaceholder")}
            className="w-full rounded-md border border-line bg-page px-3 py-2 text-sm text-ink focus:border-focus focus:outline-none"
          />
        </div>
      </div>
    </Dialog>
  )
}
