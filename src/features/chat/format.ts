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

/** Bubble timestamp like WhatsApp: time only, with AM/PM (ص/م in Arabic), no date. */
export function chatBubbleTime(
  iso: string | null | undefined,
  language: AppLanguage,
): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleTimeString(localeFor(language), {
    hour: "numeric",
    minute: "2-digit",
  })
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
  const time = chatBubbleTime(iso, language)

  if (date.getTime() >= startOfToday) return time
  if (date.getTime() >= startOfToday - 24 * 60 * 60 * 1000) return yesterday
  return formatDateTime(iso, localeFor(language)).split(" ")[0]
}

/**
 * A day separator label like WhatsApp: "Today" / "Yesterday", then in the current
 * year "Sunday 15 Nov" (no year), and in past years "15 Nov 2025".
 */
export function dayLabel(
  iso: string,
  language: AppLanguage,
  today: string,
  yesterday: string,
): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso

  const startOfDay = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
  const now = new Date()
  const dayStart = startOfDay(date)

  if (dayStart === startOfDay(now)) return today
  if (
    dayStart ===
    startOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  ) {
    return yesterday
  }

  // en-GB gives WhatsApp's "Sunday 15 Nov" order; en-US would print "Sunday, Nov 15".
  const locale = language === "ar" ? "ar-EG" : "en-GB"
  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString(locale, {
      weekday: "long",
      day: "numeric",
      month: "short",
    })
  }
  return date.toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

export function dayKey(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso : date.toDateString()
}
