import { addDays, isValidIsoDate, weekdayIndex } from "./date"

/** Working days an offer stays valid when nothing else is typed. */
export const DEFAULT_VALIDITY_DAYS = 7

/** Weekday indexes that are not working days: Friday and Saturday. */
const WEEKEND_DAYS: readonly number[] = [5, 6]

/** Longest validity the builder accepts. */
export const MAX_VALIDITY_DAYS = 365

/**
 * A validity typed in the builder as a whole number of working days, between 0 and
 * `MAX_VALIDITY_DAYS`. Anything that is not a number counts as 0, which hides
 * the validity row of the document.
 */
export function normalizeValidityDays(value: unknown): number {
  const days = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(days)) return 0
  return Math.min(MAX_VALIDITY_DAYS, Math.max(0, Math.floor(days)))
}

/**
 * Day an offer expires: the last of the validity working days, counted from the
 * issue date itself (day 1 when it is a working day). Fridays and Saturdays are
 * not counted.
 * Returns an ISO day string (`YYYY-MM-DD`).
 */
export function expiryDateFrom(issueDate: string, days: number): string {
  if (!isValidIsoDate(issueDate)) return issueDate

  // Start the day before, so that the issue date is counted too.
  let expiry = addDays(issueDate, -1)
  let remaining = normalizeValidityDays(days)
  if (remaining === 0) return issueDate

  while (remaining > 0) {
    expiry = addDays(expiry, 1)
    if (!WEEKEND_DAYS.includes(weekdayIndex(expiry))) remaining -= 1
  }
  return expiry
}
