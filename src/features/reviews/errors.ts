import { isApiError } from "../../lib/api/errors"

/** Returns actionable field/validation errors (e.g. from 400 submit-review) when present. */
export function formatReviewError(cause: unknown, fallback: string): string {
  if (isApiError(cause) && Array.isArray(cause.errors) && cause.errors.length > 0) {
    return cause.errors.join(" ")
  }
  return cause instanceof Error ? cause.message : fallback
}
