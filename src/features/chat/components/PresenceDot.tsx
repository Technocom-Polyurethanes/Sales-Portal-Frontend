import { useTranslation } from "../../../i18n/I18nProvider"

/** A green dot on an avatar when the user is online; nothing at all when offline. */
export default function PresenceDot({
  online,
  className = "",
}: {
  online: boolean
  className?: string
}) {
  const { t } = useTranslation()
  if (!online) return null

  return (
    <span
      role="img"
      aria-label={t("chat.online")}
      title={t("chat.online")}
      className={`absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-surface bg-success ${className}`}
    />
  )
}
