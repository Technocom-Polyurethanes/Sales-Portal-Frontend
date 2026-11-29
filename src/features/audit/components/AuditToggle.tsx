import type { MouseEvent } from "react"

import Icon from "../../../components/ui/Icon"
import { useTranslation } from "../../../i18n/I18nProvider"
import { formatDateTime } from "../../../lib/formatters/date"
import type { Locale } from "../../../lib/formatters/locale"
import type { AuditLog } from "../types"

/** A click anywhere on an entry opens it, unless it hit a control or selected text. */
export function toggleFromRow(event: MouseEvent, toggle: () => void) {
  const control = (event.target as Element).closest("a, button")
  if (control || window.getSelection()?.toString()) return
  toggle()
}

export type AuditToggleProps = {
  row: AuditLog
  open: boolean
  locale: Locale
  panelId: string
  onToggle: (id: string) => void
}

export default function AuditToggle({
  row,
  open,
  locale,
  panelId,
  onToggle,
}: AuditToggleProps) {
  const { t } = useTranslation()

  return (
    <button
      type="button"
      data-audit-toggle
      onClick={() => onToggle(row.id)}
      aria-expanded={open}
      aria-controls={panelId}
      aria-label={`${t("audit.row.details")}: ${row.description} (${formatDateTime(row.occurredAt, locale)})`}
      className="activity-press inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:text-primary"
    >
      <Icon
        name="chevron"
        size={16}
        className={`transition-transform ${open ? "rotate-90" : "rtl:rotate-180"}`}
      />
    </button>
  )
}
