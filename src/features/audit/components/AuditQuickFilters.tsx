import { useTranslation } from "../../../i18n/I18nProvider"
import type { AuditQueryState } from "./auditQueryState"

export type AuditQuickFiltersProps = {
  state: AuditQueryState
  onChange: (patch: Partial<AuditQueryState>) => void
}

/** One-click cuts of the log, kept separate from the removable filter chips. */
export default function AuditQuickFilters({
  state,
  onChange,
}: AuditQuickFiltersProps) {
  const { t } = useTranslation()
  const quick = [
    {
      key: "failures",
      patch: { outcome: "failure" },
      clear: { outcome: "" },
      active: state.outcome === "failure",
    },
    {
      key: "signIns",
      patch: { category: "auth" },
      clear: { category: "" },
      active: state.category === "auth",
    },
    {
      key: "offerChanges",
      patch: { category: "offers" },
      clear: { category: "" },
      active: state.category === "offers",
    },
    {
      key: "userManagement",
      patch: { category: "users" },
      clear: { category: "" },
      active: state.category === "users",
    },
  ] as const

  return (
    <div className="flex flex-wrap items-center gap-2">
      {quick.map((item) => (
        <button
          key={item.key}
          type="button"
          aria-pressed={item.active}
          onClick={() => onChange(item.active ? item.clear : item.patch)}
          className={`activity-press min-h-11 rounded-full border px-3 text-xs ${
            item.active
              ? "border-primary bg-primary-soft text-primary"
              : "border-line-soft bg-surface text-muted"
          }`}
        >
          {t(`audit.quick.${item.key}`)}
        </button>
      ))}
    </div>
  )
}
