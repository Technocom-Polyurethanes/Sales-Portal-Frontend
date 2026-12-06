import type { AppLanguage } from "../../i18n/direction"
import { formatDateTime } from "../../lib/formatters/date"

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB"
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`
  const mb = kb / 1024
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`
}

export function localeFor(language: AppLanguage): "en-US" | "ar-EG" {
  return language === "ar" ? "ar-EG" : "en-US"
}

/** Today = time, yesterday = "Yesterday", else the localised date. */
export function chatTimeLabel(
  iso: string | null | undefined,
  language: AppLanguage,
  yesterday: string,
): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""

  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const time = date.toLocaleTimeString(localeFor(language), {
    hour: "2-digit",
    minute: "2-digit",
  })

  if (date.getTime() >= startOfToday) return time
  if (date.getTime() >= startOfToday - 24 * 60 * 60 * 1000) return yesterday
  return formatDateTime(iso, localeFor(language)).split(" ")[0]
}

/** A day separator label: the localised long date. */
export function dayLabel(iso: string, language: AppLanguage): string {
  return new Date(iso).toLocaleDateString(localeFor(language), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })
}

export function dayKey(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso : date.toDateString()
}
