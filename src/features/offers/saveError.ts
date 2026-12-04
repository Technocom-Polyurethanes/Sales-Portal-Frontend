import { ApiError } from "../../lib/api/types"

/**
 * True when a failed save may still have reached the database: the connection dropped
 * (a rejected `fetch` is a TypeError, an XHR failure is status 0) or the server or a proxy
 * answered 5xx. The outcome is unknown, so the user must be told the draft is kept and that
 * saving again is safe, because the draft carries one Idempotency-Key for every attempt.
 *
 * A 4xx is a definite refusal (validation, conflict, permissions) and is not unconfirmed.
 */
export function isUnconfirmedSave(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status === 0 || error.status >= 500
  }
  return error instanceof TypeError
}
