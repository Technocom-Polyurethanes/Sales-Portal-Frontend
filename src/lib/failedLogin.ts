const KEY = "technocom.failedLogins"

type Hint = { username: string; at: number }

export function rememberFailedLogin(username: string) {
  if (typeof sessionStorage === "undefined" || !username) return

  let hints: Hint[] = []
  try {
    hints = JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as Hint[]
  } catch {
    hints = []
  }
  if (!Array.isArray(hints)) hints = []

  sessionStorage.setItem(
    KEY,
    JSON.stringify([{ username, at: Date.now() }, ...hints].slice(0, 10)),
  )
}

/** Recent attempts from this tab, matched by time, label rows the server left blank. */
export function failedLoginUsername(row: {
  action: string
  actorUsername?: string | null
  actorFullName?: string | null
  occurredAt: string
}): string | undefined {
  if (
    row.action !== "auth.login_failed" ||
    row.actorUsername ||
    row.actorFullName ||
    typeof sessionStorage === "undefined"
  ) {
    return
  }

  const raw = sessionStorage.getItem(KEY)
  if (!raw) return

  try {
    const hints = JSON.parse(raw) as Hint[]
    if (!Array.isArray(hints)) return
    const occurred = Date.parse(row.occurredAt)
    if (Number.isNaN(occurred)) return

    return hints
      .filter(
        (hint) =>
          hint.username &&
          hint.at &&
          Math.abs(hint.at - occurred) <= 15 * 60_000,
      )
      .sort(
        (a, b) => Math.abs(a.at - occurred) - Math.abs(b.at - occurred),
      )[0]?.username
  } catch {
    return
  }
}
