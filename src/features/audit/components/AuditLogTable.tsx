import { Fragment } from "react"

import { useTranslation } from "../../../i18n/I18nProvider"
import type { Locale } from "../../../lib/formatters/locale"
import type { AuditLog } from "../types"
import AuditLogRow from "./AuditLogRow"
import { groupByDay } from "./groupByDay"

export type AuditLogTableProps = {
  rows: AuditLog[]
  openId: string | null
  newIds: Set<string>
  now: number
  locale: Locale
  onToggle: (id: string) => void
  onUser: (actorId: string) => void
  onRecord: (entityType: string, entityId: string) => void
}

const HEAD =
  "px-3 py-2.5 text-start text-xs font-semibold text-muted first:ps-4"

export default function AuditLogTable({
  rows,
  openId,
  newIds,
  now,
  locale,
  onToggle,
  onUser,
  onRecord,
}: AuditLogTableProps) {
  const { t } = useTranslation()
  const groups = groupByDay(rows, locale, t)

  return (
    <table className="w-full table-fixed border-collapse text-sm">
      <colgroup>
        <col className="w-32" />
        <col className="w-48 xl:w-64" />
        <col />
        <col className="w-28" />
        <col className="w-14" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col" className={HEAD}>
            {t("audit.fields.when")}
          </th>
          <th scope="col" className={HEAD}>
            {t("audit.fields.actor")}
          </th>
          <th scope="col" className={HEAD}>
            {t("audit.fields.activity")}
          </th>
          <th scope="col" className={HEAD}>
            {t("audit.fields.outcome")}
          </th>
          <th scope="col">
            <span className="sr-only">{t("audit.fields.details")}</span>
          </th>
        </tr>
      </thead>
        <tbody>
          {groups.map((group) => (
            <Fragment key={group.key}>
              <tr>
                <th
                  scope="colgroup"
                  colSpan={5}
                  className="border-t border-line-soft bg-page px-4 py-1.5 text-start text-xs font-semibold text-muted"
                >
                  {group.label}
                </th>
              </tr>
              {group.rows.map((row) => (
                <AuditLogRow
                  key={row.id}
                  row={row}
                  open={openId === row.id}
                  isNew={newIds.has(row.id)}
                  now={now}
                  locale={locale}
                  panelId={`audit-details-${row.id}`}
                  onToggle={onToggle}
                  onUser={onUser}
                  onRecord={onRecord}
                />
              ))}
            </Fragment>
          ))}
        </tbody>
    </table>
  )
}
