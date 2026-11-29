import { useTranslation } from "../../../i18n/I18nProvider"
import { outcomeLabel } from "../labels"
import type { AuditLog } from "../types"

export type AuditOutcomeProps = { row: AuditLog }

/** Success stays quiet so that failures are what the eye finds. */
export default function AuditOutcome({ row }: AuditOutcomeProps) {
  const { t } = useTranslation()
  const failed = row.outcome === "failure"

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] ${
        failed ? "font-semibold text-danger" : "text-muted"
      }`}
    >
      <span
        aria-hidden="true"
        className={`size-1.5 rounded-full ${failed ? "bg-danger" : "bg-success"}`}
      />
      {failed && row.statusCode
        ? t("audit.failedStatus", { code: row.statusCode })
        : outcomeLabel(row.outcome, t)}
    </span>
  )
}
