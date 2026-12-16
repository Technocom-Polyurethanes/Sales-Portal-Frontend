// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"

import {
  acquirePrintTitle,
  resetDocumentTitleStateForTests,
  setUnreadTitleCount,
} from "./documentTitle"

describe("documentTitle coordinator", () => {
  afterEach(() => {
    resetDocumentTitleStateForTests()
    document.title = "Technocom Portal"
  })

  it("formats unread counts in the document title", () => {
    document.title = "Technocom Portal"

    setUnreadTitleCount(0)
    expect(document.title).toBe("Technocom Portal")

    setUnreadTitleCount(5)
    expect(document.title).toBe("(5) Technocom Portal")

    setUnreadTitleCount(99)
    expect(document.title).toBe("(99) Technocom Portal")

    setUnreadTitleCount(100)
    expect(document.title).toBe("(99+) Technocom Portal")
  })

  it("keeps print title while chat unread count changes, then restores badge", () => {
    document.title = "Technocom Portal"
    setUnreadTitleCount(2)
    expect(document.title).toBe("(2) Technocom Portal")

    const release = acquirePrintTitle("Offer no. 0303-2026")
    expect(document.title).toBe("Offer no. 0303-2026")

    setUnreadTitleCount(3)
    expect(document.title).toBe("Offer no. 0303-2026")

    release()
    expect(document.title).toBe("(3) Technocom Portal")

    release()
    expect(document.title).toBe("(3) Technocom Portal")
  })

  it("does not let an older release clear a newer print title", () => {
    document.title = "Technocom Portal"

    const releaseFirst = acquirePrintTitle("Offer no. 0001-2026")
    const releaseSecond = acquirePrintTitle("Offer no. 0002-2026")

    releaseFirst()
    expect(document.title).toBe("Offer no. 0002-2026")

    releaseSecond()
    expect(document.title).toBe("Technocom Portal")
  })

  it("restores the original title when no chat base is registered", () => {
    document.title = "Technocom Portal"

    const release = acquirePrintTitle("عرض اسعار رقم 0303-2026")
    expect(document.title).toBe("عرض اسعار رقم 0303-2026")

    release()
    expect(document.title).toBe("Technocom Portal")
  })
})
