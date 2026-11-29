import { formatIsoDay } from "../../../lib/formatters/date"
import { localeForLanguage } from "../../../lib/formatters/locale"
import { useTranslation } from "../../../i18n/I18nProvider"
import type { AuditSummary } from "../types"

export type AuditSummaryChartProps = {
  summary: AuditSummary | undefined
  longRange: boolean
}

function localDayKey(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Backend buckets can skip days; a timeline must still show those days as zero. */
function daySeries(values: number[], keys: string[] | undefined) {
  const today = new Date()
  if (!keys || keys.length !== values.length) {
    return values.map((count, index) => {
      const date = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - (values.length - 1 - index),
      )
      return { key: localDayKey(date), count }
    })
  }

  const counts = new Map(keys.map((key, index) => [key, values[index]]))
  const first = keys[0].split("-").map(Number)
  const last = keys[keys.length - 1].split("-").map(Number)
  const cursor = new Date(first[0], first[1] - 1, first[2])
  const end = new Date(last[0], last[1] - 1, last[2])
  const series: Array<{ key: string; count: number }> = []
  while (cursor <= end && series.length < 366) {
    const key = localDayKey(cursor)
    series.push({ key, count: counts.get(key) ?? 0 })
    cursor.setDate(cursor.getDate() + 1)
  }
  return series
}

export default function AuditSummaryChart({
  summary,
  longRange,
}: AuditSummaryChartProps) {
  const { t, language } = useTranslation()
  const source = longRange ? summary?.byDay : summary?.byHour
  const values = Array.isArray(source) ? source : []
  const label = t(
    longRange ? "audit.summary.chartDay" : "audit.summary.chartHour",
  )

  const locale = localeForLanguage(language)
  const series = longRange ? daySeries(values, summary?.byDayKeys) : []
  const display = series.length > 0 ? series.map((item) => item.count) : values
  const max = Math.max(1, ...display)
  const labelAt = (index: number) => {
    if (!longRange) return `${String(index).padStart(2, "0")}:00`
    const key = series[index]?.key
    return formatIsoDay(key, locale)
  }

  return (
    <div className="rounded-xl border border-line-soft bg-surface px-3 py-2">
      <p className="mb-1.5 text-xs font-semibold text-muted">{label}</p>
      {display.length === 0 || display.every((value) => value === 0) ? (
        <p className="py-2 text-xs text-muted">
          {t("audit.summary.chartEmpty")}
        </p>
      ) : (
        <>
          <div dir="ltr" className="flex h-6 items-end gap-0.5" aria-hidden="true">
            {display.map((value, index) => (
              <span
                key={index}
                title={`${labelAt(index)}: ${value}`}
                className="min-w-0 flex-1 rounded-t-sm bg-primary/60"
                style={{
                  height:
                    value === 0
                      ? "4px"
                      : `${Math.max(10, (value / max) * 100)}%`,
                }}
              />
            ))}
          </div>
          <div
            dir="ltr"
            className="mt-0.5 flex justify-between text-[11px] text-muted"
            aria-hidden="true"
          >
            <span>{labelAt(0)}</span>
            <span>{labelAt(display.length - 1)}</span>
          </div>
          <span className="sr-only">
            {t("audit.summary.chartSummary", {
              label,
              values: display.join(", "),
            })}
          </span>
        </>
      )}
    </div>
  )
}
