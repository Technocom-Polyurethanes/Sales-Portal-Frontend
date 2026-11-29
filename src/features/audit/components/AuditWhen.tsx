import { formatDateTime } from "../../../lib/formatters/date"
import type { Locale } from "../../../lib/formatters/locale"
import { formatRelative } from "../../../lib/formatters/relative"
import type { AuditLog } from "../types"

export type AuditWhenProps = {
  row: AuditLog
  now: number
  locale: Locale
  /** Adds "2 minutes ago" under the clock time. */
  relative?: boolean
}

/** Log-style clock time; the day is already named by the group header. */
export default function AuditWhen({
  row,
  now,
  locale,
  relative = false,
}: AuditWhenProps) {
  const full = formatDateTime(row.occurredAt, locale)

  return (
    <time dateTime={row.occurredAt} title={full} className="block">
      <span className="block font-mono text-[13px] tabular-nums text-ink">
        <bdi dir="ltr">{full.split(" ")[1] ?? full}</bdi>
      </span>
      {relative && (
        <span className="block text-xs text-muted">
          {formatRelative(row.occurredAt, now, locale)}
        </span>
      )}
    </time>
  )
}
