import { Link } from "react-router-dom"

import Icon from "../../../components/ui/Icon"
import { useTranslation } from "../../../i18n/I18nProvider"
import { formatDateTime } from "../../../lib/formatters/date"
import type { Locale } from "../../../lib/formatters/locale"
import { auditEntityRoute } from "../entityRoute"
import type { AuditLog } from "../types"
import AuditAction from "./AuditAction"
import AuditActor from "./AuditActor"
import AuditExpansion from "./AuditExpansion"
import AuditLogDetails from "./AuditLogDetails"
import AuditOutcome from "./AuditOutcome"
import AuditWhen from "./AuditWhen"

export type AuditLogRowProps = {
  row: AuditLog
  open: boolean
  isNew: boolean
  now: number
  locale: Locale
  panelId: string
  onToggle: (id: string) => void
  onUser: (actorId: string) => void
  onRecord: (entityType: string, entityId: string) => void
}

export default function AuditLogRow({
  row,
  open,
  isNew,
  now,
  locale,
  panelId,
  onToggle,
  onUser,
  onRecord,
}: AuditLogRowProps) {
  const { t } = useTranslation()
  const failed = row.outcome === "failure"
  const entityRoute = auditEntityRoute(row.entityRoute)
  const cell = "px-4 py-3 align-top"

  return (
    <>
      <tr className={isNew ? "activity-row-new" : ""}>
        <td
          className={`${cell} w-32 ${failed ? "border-s-2 border-danger/40" : ""}`}
        >
          <AuditWhen row={row} now={now} locale={locale} />
        </td>
        <td className={`${cell} wrap-anywhere`}>
          <AuditActor row={row} />
        </td>
        <td className={`${cell} wrap-anywhere`}>
          <AuditAction row={row} />
        </td>
        <td className={`${cell} wrap-anywhere`}>
          <span className="block text-sm text-ink">
            {row.description}
          </span>
          {entityRoute && row.entityLabel && (
            <Link
              to={entityRoute}
              className="mt-1 block wrap-anywhere text-xs text-primary hover:underline"
              dir="ltr"
            >
              {row.entityLabel}
            </Link>
          )}
        </td>
        <td className={cell}>
          <AuditOutcome row={row} />
        </td>
        <td className="p-0 text-center align-middle">
          <button
            type="button"
            onClick={() => onToggle(row.id)}
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={`${t("audit.row.details")}: ${row.description} (${formatDateTime(row.occurredAt, locale)})`}
            className="activity-press inline-flex size-11 items-center justify-center text-muted hover:bg-page hover:text-primary"
          >
            <Icon
              name="chevron"
              size={16}
              className={`transition-transform ${open ? "rotate-90" : ""}`}
            />
          </button>
        </td>
      </tr>
      <tr>
        <td colSpan={6} className="p-0">
          <AuditExpansion id={panelId} open={open}>
            <AuditLogDetails row={row} onUser={onUser} onRecord={onRecord} />
          </AuditExpansion>
        </td>
      </tr>
    </>
  )
}
