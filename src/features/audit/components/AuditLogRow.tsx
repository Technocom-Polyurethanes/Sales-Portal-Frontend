import type { Locale } from "../../../lib/formatters/locale"
import type { AuditLog } from "../types"
import AuditActor from "./AuditActor"
import AuditEvent, { AuditCategoryIcon } from "./AuditEvent"
import AuditExpansion from "./AuditExpansion"
import AuditLogDetails from "./AuditLogDetails"
import AuditOutcome from "./AuditOutcome"
import AuditToggle, { toggleFromRow } from "./AuditToggle"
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
  const failed = row.outcome === "failure"
  const cell = "px-3 py-2.5 align-middle first:ps-4"

  return (
    <>
      <tr
        onClick={(event) => toggleFromRow(event, () => onToggle(row.id))}
        className={`cursor-pointer border-t border-line-soft hover:bg-gray-200 ${
          isNew ? "activity-row-new" : ""
        }`}
      >
        <td
          className={`${cell} ${failed ? "first:border-s-2 first:border-s-danger" : ""}`}
        >
          <AuditWhen row={row} now={now} locale={locale} relative />
        </td>
        <td className={cell}>
          <AuditActor row={row} />
        </td>
        <td className={`${cell} wrap-anywhere`}>
          <div className="flex flex-col gap-1">
            <span className="flex items-center gap-3">
              <AuditCategoryIcon row={row} />
              <AuditEvent row={row} />
            </span>
            {row.description && (
              <p className="text-xs text-muted line-clamp-1">{row.description}</p>
            )}
          </div>
        </td>
        <td className={cell}>
          <AuditOutcome row={row} />
        </td>
        <td className="pe-2 text-end align-middle">
          <AuditToggle
            row={row}
            open={open}
            locale={locale}
            panelId={panelId}
            onToggle={onToggle}
          />
        </td>
      </tr>
      <tr>
        <td colSpan={5} className="p-0">
          <AuditExpansion id={panelId} open={open}>
            <AuditLogDetails row={row} onUser={onUser} onRecord={onRecord} />
          </AuditExpansion>
        </td>
      </tr>
    </>
  )
}
