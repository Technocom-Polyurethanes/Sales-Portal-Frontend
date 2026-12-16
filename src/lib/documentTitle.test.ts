// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"

import {
  beginPrintDocumentTitle,
  initChatDocumentTitle,
  resetDocumentTitleState,
  setChatUnreadCount,
} from "./documentTitle"

describe("documentTitle coordinator", () => {
  afterEach(() => {
    resetDocumentTitleState()
    document.title = "Technocom Portal"
  })

  it("keeps print title while chat unread count changes, then restores badge", () => {
    document.title = "Technocom Portal"
    initChatDocumentTitle()
    setChatUnreadCount(2)
    expect(document.title).toBe("(2) Technocom Portal")

    const restore = beginPrintDocumentTitle("Offer no. 0303-2026")
    expect(document.title).toBe("Offer no. 0303-2026")

    setChatUnreadCount(3)
    expect(document.title).toBe("Offer no. 0303-2026")

    restore()
    expect(document.title).toBe("(3) Technocom Portal")
  })

  it("restores the original title when no chat base is registered", () => {
    document.title = "Technocom Portal"
    const restore = beginPrintDocumentTitle("عرض اسعار رقم 0303-2026")
    expect(document.title).toBe("عرض اسعار رقم 0303-2026")
    restore()
    expect(document.title).toBe("Technocom Portal")
  })
})
