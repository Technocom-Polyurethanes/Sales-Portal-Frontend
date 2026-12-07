import { describe, expect, it } from "vitest"

import { chatBubbleTime, dayLabel } from "./format"

describe("chatBubbleTime", () => {
  it("shows time only with AM/PM, like WhatsApp", () => {
    const afternoon = new Date(2026, 11, 1, 15, 5).toISOString()
    expect(chatBubbleTime(afternoon, "en")).toBe("3:05 PM")

    const morning = new Date(2026, 11, 1, 9, 5).toISOString()
    expect(chatBubbleTime(morning, "en")).toBe("9:05 AM")
  })

  it("localises the AM/PM marker in Arabic and never shows a date", () => {
    const afternoon = new Date(2026, 11, 1, 15, 5).toISOString()
    const label = chatBubbleTime(afternoon, "ar")
    expect(label).toContain("م")
    expect(label).not.toContain("2026")
    expect(label).not.toContain("01/12")
  })

  it("returns empty for missing or invalid timestamps", () => {
    expect(chatBubbleTime(null, "en")).toBe("")
    expect(chatBubbleTime("not-a-date", "en")).toBe("")
  })
})

describe("dayLabel", () => {
  const now = new Date()
  const at = (date: Date) => date.toISOString()

  it("shows Today and Yesterday for the last two days", () => {
    expect(dayLabel(at(now), "en", "Today", "Yesterday")).toBe("Today")
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 10)
    expect(dayLabel(at(yesterday), "en", "Today", "Yesterday")).toBe("Yesterday")
    expect(dayLabel(at(yesterday), "ar", "اليوم", "أمس")).toBe("أمس")
  })

  it("shows weekday and short month without a year in the current year", () => {
    const label = dayLabel(
      at(new Date(now.getFullYear(), 0, 2, 10)),
      "en",
      "Today",
      "Yesterday",
    )
    expect(label.endsWith("2 Jan")).toBe(true)
    expect(label).not.toContain(String(now.getFullYear()))
  })

  it("shows day, short month and year for past years", () => {
    const pastYear = now.getFullYear() - 1
    expect(
      dayLabel(at(new Date(pastYear, 10, 15, 10)), "en", "Today", "Yesterday"),
    ).toBe(`15 Nov ${pastYear}`)
  })
})
