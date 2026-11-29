import { useTranslation } from "../../../i18n/I18nProvider"
import type { AuditSummary } from "../types"
import AuditSummaryChart from "./AuditSummaryChart"

export type AuditSummaryStripProps = {
  summary: AuditSummary | undefined
  longRange: boolean
  onFilter: (key: "category" | "outcome", value: string) => void
}
export default function AuditSummaryStrip({
  summary,
  longRange,
  onFilter,
}: AuditSummaryStripProps) {
  const { t } = useTranslation()

  return (
    <section
      className="mb-4 overflow-hidden rounded-xl border border-line-soft bg-surface"
      aria-label={t("audit.summary.label")}>
      <AuditSummaryChart summary={summary} longRange={longRange} />
    </section>
  )
}
