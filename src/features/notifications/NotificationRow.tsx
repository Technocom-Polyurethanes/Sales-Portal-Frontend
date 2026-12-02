import Icon from "../../components/ui/Icon"
import { useTranslation } from "../../i18n/I18nProvider"
import { formatDateTime } from "../../lib/formatters/date"
import type { Locale } from "../../lib/formatters/locale"

import type { FormattedNotification } from "./formatters"
import type { Notification } from "./types"

export type NotificationRowProps = {
  item: Notification
  formatted: FormattedNotification
  locale: Locale
  onOpen: () => void
  onDelete: () => void
}

export default function NotificationRow({
  item,
  formatted,
  locale,
  onOpen,
  onDelete,
}: NotificationRowProps) {
  const { t } = useTranslation()
  const { title, description, time, route, clickable } = formatted
  const content = (
    <span className="flex w-full items-start gap-2 text-start">
      {!item.readAt && (
        <span
          aria-hidden="true"
          className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
        />
      )}
      <span className="min-w-0 flex-1">
        <span
          title={title}
          className={`block truncate text-sm ${
            item.readAt ? "font-normal text-muted" : "font-semibold text-ink"
          }`}
        >
          {title}
        </span>
        <span className="mt-0.5 block wrap-break-words text-xs text-muted">
          {description}
        </span>
      </span>
      <span
        title={formatDateTime(item.createdAt, locale)}
        className="shrink-0 text-xs text-muted"
      >
        {time}
      </span>
    </span>
  )

  return (
    <li className="flex items-center">
      {clickable && route ? (
        <button
          type="button"
          aria-label={`${
            item.readAt ? "" : `${t("notifications.unreadItem")}. `
          }${title}. ${description}`}
          onClick={onOpen}
          className="flex min-w-0 flex-1 px-4 py-3 text-start transition-colors hover:bg-page focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        >
          {content}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 px-4 py-3">{content}</div>
      )}
      <button
        type="button"
        aria-label={t("notifications.deleteItem", { title })}
        onClick={onDelete}
        className="me-2 mt-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-danger/10 hover:text-danger focus-visible:outline-2 focus-visible:outline-primary"
      >
        <Icon name="close" size={16} />
      </button>
    </li>
  )
}
