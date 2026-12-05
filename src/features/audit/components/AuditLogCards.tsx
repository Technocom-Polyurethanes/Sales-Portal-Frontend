import { useTranslation } from "../../../i18n/I18nProvider"
import type { Locale } from "../../../lib/formatters/locale"
import type { AuditLog } from "../types"
import AuditEvent, { AuditCategoryIcon } from "./AuditEvent"
import AuditExpansion from "./AuditExpansion"
import AuditLogDetails from "./AuditLogDetails"
import AuditOutcome from "./AuditOutcome"
import AuditToggle, { toggleFromRow } from "./AuditToggle"
import AuditWhen from "./AuditWhen"
import { groupByDay } from "./groupByDay"

export type AuditLogCardsProps = {
  rows: AuditLog[]
  openId: string | null
  newIds: Set<string>
  now: number
  locale: Locale
  onToggle: (id: string) => void
  onUser: (actorId: string) => void
  onRecord: (entityType: string, entityId: string) => void
}

export default function AuditLogCards({
  rows,
  openId,
  newIds,
  now,
  locale,
  onToggle,
  onUser,
  onRecord,
}: AuditLogCardsProps) {
  const { t } = useTranslation()
  const groups = groupByDay(rows, locale, t)

  return (
    <div>
      {groups.map((group) => (
        <section key={group.key}>
          <h3 className="border-b border-line-soft bg-gray-300/40 px-3 py-1.5 text-xs font-semibold text-muted">
            {group.label}
          </h3>
          {group.rows.map((row) => {
            const open = openId === row.id
            const failed = row.outcome === "failure"
            const panelId = `audit-details-${row.id}`
            return (
              <article
                key={row.id}
                className={`border-b border-line-soft ${
                  failed ? "border-s-2 border-s-danger" : ""
                } ${newIds.has(row.id) ? "activity-row-new" : ""}`}
              >
                <div
                  onClick={(event) =>
                    toggleFromRow(event, () => onToggle(row.id))
                  }
                  className="flex items-start gap-3 py-3 ps-3"
                >
                  <AuditCategoryIcon row={row} />
                  <div className="min-w-0 flex-1">
                    <AuditEvent row={row} />
                    {row.description && (
                      <p className="mt-1 text-xs text-muted line-clamp-2">{row.description}</p>
                    )}
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                      <AuditWhen row={row} now={now} locale={locale} />
                      <span className="min-w-0 truncate">
                        {row.actorUsername && !row.actorUserId
                          ? row.actorUsername
                          : row.actorFullName || t("audit.unknownUser")}
                      </span>
                      {failed && <AuditOutcome row={row} />}
                    </p>
                  </div>
                  <AuditToggle
                    row={row}
                    open={open}
                    locale={locale}
                    panelId={panelId}
                    onToggle={onToggle}
                  />
                </div>
                <AuditExpansion id={panelId} open={open}>
                  <AuditLogDetails
                    row={row}
                    onUser={onUser}
                    onRecord={onRecord}
                  />
                </AuditExpansion>
              </article>
            )
          })}
        </section>
      ))}
    </div>
  )
}
