type PrintOverride = {
  token: symbol
  title: string
}

let baseTitle: string | null = null
let unreadBadge = ""
let activePrint: PrintOverride | null = null

function getBaseTitle(): string {
  if (baseTitle === null && typeof document !== "undefined") {
    baseTitle = document.title
  }
  return baseTitle ?? ""
}

function renderTitle() {
  if (typeof document === "undefined") return
  document.title = activePrint
    ? activePrint.title
    : `${unreadBadge}${getBaseTitle()}`
}

export function setUnreadTitleCount(unread: number): void {
  unreadBadge = unread <= 0 ? "" : `(${unread > 99 ? "99+" : unread}) `
  if (activePrint) return
  renderTitle()
}

export function acquirePrintTitle(title: string): () => void {
  if (typeof document === "undefined") return () => {}

  getBaseTitle()

  const token = Symbol("print-title")

  activePrint = { token, title }
  renderTitle()

  let released = false

  return () => {
    if (released || activePrint?.token !== token) return
    released = true
    activePrint = null
    renderTitle()
  }
}

// Test-only helper.
export function resetDocumentTitleStateForTests(): void {
  baseTitle = null
  unreadBadge = ""
  activePrint = null
}
