let baseTitle = ""
let unreadBadge = ""
let printTitle: string | null = null
let titleBeforePrint = ""

function renderTitle() {
  if (typeof document === "undefined") return
  if (printTitle !== null) {
    document.title = printTitle
    return
  }
  if (!baseTitle && !unreadBadge) return
  document.title = `${unreadBadge}${baseTitle}`
}

export function initChatDocumentTitle() {
  if (typeof document === "undefined" || baseTitle) return
  baseTitle = document.title
}

export function setChatUnreadCount(count: number) {
  unreadBadge = count > 0 ? `(${count > 99 ? "99+" : count}) ` : ""
  renderTitle()
}

export function beginPrintDocumentTitle(title: string): () => void {
  if (typeof document === "undefined") return () => {}
  if (printTitle === null) titleBeforePrint = document.title
  printTitle = title
  renderTitle()

  let released = false
  return () => {
    if (released) return
    released = true
    printTitle = null
    if (baseTitle) {
      renderTitle()
    } else {
      document.title = titleBeforePrint
    }
  }
}

// Test-only helper.
export function resetDocumentTitleState() {
  baseTitle = ""
  unreadBadge = ""
  printTitle = null
  titleBeforePrint = ""
}
