import { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"

import Button from "../../components/ui/Button"
import ConfirmDialog from "../../components/ui/ConfirmDialog"
import EmptyState from "../../components/ui/EmptyState"
import Icon from "../../components/ui/Icon"
import Skeleton from "../../components/ui/Skeleton"
import { useTranslation } from "../../i18n/I18nProvider"
import { isMockApi } from "../../lib/api/mode"
import { localeForLanguage } from "../../lib/formatters/locale"
import { useFocusTrap } from "../../lib/hooks/useFocusTrap"

import { formatNotification } from "./formatters"
import NotificationRow from "./NotificationRow"
import { useNotifications } from "./NotificationsProvider"

type PendingDelete =
  | { kind: "one"; id: string; title: string }
  | { kind: "all" }
export default function NotificationBell() {
  const {
    items,
    unreadCount,
    loading,
    error,
    retry,
    markAsRead,
    markAllRead,
    deleteNotification,
    clearAll,
  } = useNotifications()
  const { t, language, direction } = useTranslation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [pending, setPending] = useState<PendingDelete | null>(null)
  const [busy, setBusy] = useState(false)
  const wrapper = useRef<HTMLDivElement>(null)
  const bell = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const locale = localeForLanguage(language)
  useFocusTrap(open && !pending, panel)

  useEffect(() => {
    if (!open) return

    const onPointerDown = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) setOpen(false)
    }
    document.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [open, pending])

  useEffect(() => {
    if (!open) return

    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [open])

  const formatted = useMemo(
    () =>
      items.map((item) => ({
        item,
        ...formatNotification(item, t, locale, now),
      })),
    [items, t, locale, now],
  )

  async function confirmDelete() {
    if (!pending || busy) return
    setBusy(true)
    try {
      if (pending.kind === "one") await deleteNotification(pending.id)
      else await clearAll()
      setPending(null)
    } finally {
      setBusy(false)
    }
  }
  if (isMockApi()) return null

  const label =
    unreadCount > 0
      ? t("notifications.unread", { count: unreadCount })
      : t("notifications.title")

  return (
    <div ref={wrapper} className="relative">
      <button
        ref={bell}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="notifications-panel"
        onClick={() => {
          bell.current?.focus()
          setOpen((current) => !current)
        }}
        className="relative flex h-9 w-9 items-center justify-center rounded-md border border-line text-muted transition-colors hover:bg-page hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <Icon name="bell" size={18} />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -inset-e-2 -top-2 min-w-5 rounded-full bg-primary px-1 text-center text-xs font-semibold leading-5 text-on-primary"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          id="notifications-panel"
          ref={panel}
          role="dialog"
          aria-label={t("notifications.title")}
          dir={direction}
          tabIndex={-1}
          className="fixed inset-x-4 top-16 z-40 max-h-[min(30rem,calc(100vh-5rem))] overflow-hidden rounded-lg border border-line bg-surface shadow-xl focus:outline-none motion-safe:animate-panel-in sm:absolute sm:start-auto sm:inset-e-0 sm:top-11 sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <strong className="text-sm font-semibold text-ink">
              {t("notifications.title")}
            </strong>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void markAllRead()}
                >
                  {t("notifications.markAllRead")}
                </Button>
              )}
              <button
                type="button"
                aria-label={t("common.close")}
                onClick={() => setOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-page hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          </div>

          <div
            className="max-h-[min(24rem,calc(100vh-9rem))] overflow-y-auto"
            aria-busy={loading}
          >
            {loading && (
              <span role="status" className="sr-only">
                {t("notifications.loading")}
              </span>
            )}
            {error && !loading && (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 text-xs text-danger"
              >
                <span>{t("notifications.loadFailed")}</span>
                <Button type="button" size="sm" variant="ghost" onClick={retry}>
                  {t("common.retry")}
                </Button>
              </div>
            )}
            {loading ? (
              <div className="space-y-4 p-4">
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="flex items-start gap-3">
                    <Skeleton className="mt-1 h-2 w-2" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-3 w-3/4" />
                      <Skeleton className="h-3 w-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : formatted.length === 0 ? (
              <EmptyState
                title={t("notifications.empty")}
                icon={<Icon name="bell" size={28} />}
              />
            ) : (
              <ul className="divide-y divide-line">
                {formatted.map(({ item, ...notification }) => (
                  <NotificationRow
                    key={item.id}
                    item={item}
                    formatted={notification}
                    locale={locale}
                    onOpen={() => {
                      void markAsRead(item.id)
                      setOpen(false)
                      if (notification.route) navigate(notification.route)
                    }}
                    onDelete={() =>
                      setPending({
                        kind: "one",
                        id: item.id,
                        title: notification.title,
                      })
                    }
                  />
                ))}
              </ul>
            )}
          </div>
          {!loading && items.length > 0 && (
            <div className="border-t border-line p-2">
              <Button
                type="button"
                size="sm"
                variant="subtle-danger"
                className="w-full"
                onClick={() => setPending({ kind: "all" })}
              >
                {t("notifications.clearAll")}
              </Button>
            </div>
          )}
          <ConfirmDialog
            open={pending !== null}
            title={
              pending?.kind === "all"
                ? t("notifications.clearAllTitle")
                : t("notifications.deleteTitle")
            }
            message={
              pending?.kind === "all"
                ? t("notifications.clearAllMessage")
                : t("notifications.deleteMessage")
            }
            loading={busy}
            onConfirm={() => void confirmDelete()}
            onClose={() => {
              if (!busy) setPending(null)
            }}
          />
        </div>
      )}
    </div>
  )
}
