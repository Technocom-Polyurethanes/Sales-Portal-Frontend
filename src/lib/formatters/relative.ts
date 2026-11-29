import type { Locale } from "./locale"

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale).format(value)
}

/** "2 minutes ago" / "منذ دقيقتين", through one localised formatter. */
export function formatRelative(
  value: string | null | undefined,
  now: number,
  locale: Locale,
): string {
  if (!value) return ""
  const time = new Date(value).getTime()
  if (Number.isNaN(time)) return ""
  const elapsed = time - now
  const seconds = Math.round(Math.abs(elapsed) / 1000)
  let amount = 0
  let unit: Intl.RelativeTimeFormatUnit = "minute"
  if (seconds >= 60) {
    const minutes = Math.round(seconds / 60)
    amount = minutes
    if (minutes >= 60) {
      amount = Math.round(minutes / 60)
      unit = "hour"
      if (amount >= 24) {
        amount = Math.round(amount / 24)
        unit = "day"
      }
    }
  }
  return formatRelativeValue(elapsed >= 0 ? amount : -amount, unit, locale)
}

export function formatRelativeValue(
  value: number,
  unit: Intl.RelativeTimeFormatUnit,
  locale: Locale,
): string {
  return new Intl.RelativeTimeFormat(locale, {
    numeric: value > 0 ? "always" : "auto",
  }).format(value, unit)
}

/** `16d 9h 24m`; units are translated by the caller's i18n strings. */
export function splitUptime(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds || 0))
  return {
    days: Math.floor(safe / 86400),
    hours: Math.floor((safe % 86400) / 3600),
    minutes: Math.floor((safe % 3600) / 60),
  }
}

/** Human byte sizes, e.g. `1.4 GB`. */
export function formatSize(
  bytes: number | null | undefined,
  locale: Locale,
): string {
  const value = Number(bytes ?? 0)
  if (!Number.isFinite(value) || value <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB", "TB"]
  const index = Math.min(
    units.length - 1,
    Math.floor(Math.log(value) / Math.log(1024)),
  )
  const amount = value / 1024 ** index
  return `${new Intl.NumberFormat(locale, {
    maximumFractionDigits: index === 0 ? 0 : 1,
  }).format(amount)} ${units[index]}`
}

export function formatClock(
  value: string | null | undefined,
  locale: Locale,
): string {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date)
}
