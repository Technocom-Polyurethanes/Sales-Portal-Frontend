import { useTranslation } from "../../../i18n/I18nProvider"
import { actionLabel } from "../labels"
import type { AuditLog } from "../types"

export type AuditActorProps = { row: AuditLog }

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("")
}

export default function AuditActor({ row }: AuditActorProps) {
  const { t } = useTranslation()
  const anonymous = !row.actorUserId
  const failedSignIn =
    row.action === "auth.login_failed" ||
    (!row.actorUserId && row.action === "auth.login")
  const unknown = t("audit.unknownUser")
  const name = failedSignIn
    ? row.actorUsername || row.actorFullName || unknown
    : anonymous
      ? unknown
      : row.actorFullName
  const hasActor = name !== unknown
  const role = failedSignIn
    ? actionLabel("auth.login_failed", t)
    : anonymous
      ? t("audit.anonymous")
      : row.actorRole

  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden="true"
        className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
          hasActor ? "bg-primary-soft text-primary" : "bg-surface-soft text-muted"
        }`}
      >
        {hasActor ? initials(name) : "?"}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-ink">
          {name}
        </span>
        <span
          className="block truncate text-xs text-muted"
          title={`@${row.actorUsername}`}
        >
          {role}
          {row.actorUsername && (
            <>
              {" · "}
              <bdi dir="ltr">@{row.actorUsername}</bdi>
            </>
          )}
        </span>
      </span>
    </span>
  )
}
