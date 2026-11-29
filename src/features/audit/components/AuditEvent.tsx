import { Link } from "react-router-dom"

import Icon, { type IconName } from "../../../components/ui/Icon"
import english from "../../../i18n/en.json"
import { useTranslation } from "../../../i18n/I18nProvider"
import { auditEntityRoute } from "../entityRoute"
import { actionLabel, categoryLabel } from "../labels"
import type { AuditLog } from "../types"

const ICONS: Record<string, IconName> = {
  auth: "user",
  offers: "offers",
  customers: "customers",
  materials: "products",
  banks: "bank",
  catalog: "products",
  settings: "settings",
  users: "user",
  imports: "import",
}

export function AuditCategoryIcon({ row }: { row: AuditLog }) {
  const { t } = useTranslation()
  const failed = row.outcome === "failure"

  return (
    <span
      title={categoryLabel(row.category, t)}
      className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
        failed ? "bg-danger/10 text-danger" : "bg-page text-muted"
      }`}
    >
      <Icon name={ICONS[row.category] ?? "pulse"} size={16} />
      <span className="sr-only">{categoryLabel(row.category, t)}</span>
    </span>
  )
}

/** What happened: the action, then whatever the description and record add to it. */
export default function AuditEvent({ row }: { row: AuditLog }) {
  const { t } = useTranslation()
  const title = actionLabel(row.action, t)
  const route = auditEntityRoute(row.entityRoute)
  // The server writes descriptions in English, so also compare with the English label.
  const [group, verb] = row.action.split(".")
  const actions = english.audit.actions as Record<string, Record<string, string>>
  const description = row.description.trim()
  const repeats =
    description === title || description === actions[group]?.[verb]

  return (
    <span className="block min-w-0">
      <span className="block text-sm font-semibold text-ink">{title}</span>
      {!repeats && (
        <span className="block wrap-anywhere text-[13px] text-muted">
          <bdi>{row.description}</bdi>
        </span>
      )}
      {route && row.entityLabel && (
        <Link
          to={route}
          className="inline-block max-w-full wrap-anywhere py-0.5 font-mono text-xs text-primary hover:underline"
          dir="ltr"
        >
          {row.entityLabel}
        </Link>
      )}
    </span>
  )
}
