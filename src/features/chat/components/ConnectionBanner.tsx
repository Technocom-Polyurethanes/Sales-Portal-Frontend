import { useTranslation } from "../../../i18n/I18nProvider"
import type { ChatConnectionStatus } from "../transport"

/** A quiet banner inside the chat area only: never blocks the composer. */
export default function ConnectionBanner({ status }: { status: ChatConnectionStatus }) {
  const { t } = useTranslation()
  if (status === "connected" || status === "idle") return null

  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-line-soft bg-accent-soft px-4 py-1.5 text-xs font-medium text-accent"
    >
      <span
        aria-hidden="true"
        className="h-2 w-2 rounded-full border-2 border-accent border-t-transparent motion-safe:animate-spin motion-reduce:animate-none"
      />
      {status === "offline" ? t("chat.connection.offline") : t("chat.connection.connecting")}
    </div>
  )
}
