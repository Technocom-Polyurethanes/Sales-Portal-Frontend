import { describe, expect, it } from "vitest"

import {
  formatDocumentDate,
  formatDocumentMoney,
  formatDocumentNumber,
  formatPrintFilename,
} from "./format"

describe("formatDocumentNumber", () => {
  it("keeps English thousands separators", () => {
    expect(formatDocumentNumber(236518.89, "en")).toBe("236,518.89")
  })

  it("uses only a dot and no thousands separator in Arabic", () => {
    expect(formatDocumentNumber(236518.89, "ar")).toBe("236518.89")

    expect(formatDocumentNumber(39900, "ar")).toBe("39900")
  })
})

describe("formatDocumentMoney", () => {
  it("always prints two decimals, even for whole amounts", () => {
    expect(formatDocumentMoney(39900, "en")).toBe("39,900.00")

    expect(formatDocumentMoney(10, "en")).toBe("10.00")

    expect(formatDocumentMoney(236518.89, "en")).toBe("236,518.89")
  })

  it("keeps the Arabic dot decimal with no thousands separator", () => {
    expect(formatDocumentMoney(39900, "ar")).toBe("39900.00")

    expect(formatDocumentMoney(236518.89, "ar")).toBe("236518.89")
  })
})

describe("formatDocumentDate", () => {
  it("keeps English day/month/year and switches Arabic to year/month/day", () => {
    expect(formatDocumentDate("2026-11-23", "en")).toBe("23/11/2026")

    expect(formatDocumentDate("2026-11-23", "ar")).toBe("2026/11/23")
  })
})

describe("formatPrintFilename", () => {
  it("names standard references by language", () => {
    expect(
      formatPrintFilename(
        { reference: "Loc/0303-2026/YL/AA", issueDate: "2026-10-21" },
        "en",
      ),
    ).toBe("Offer no. 0303-2026")

    expect(
      formatPrintFilename(
        { reference: "Loc/0303-2026/YL/AA", issueDate: "2026-10-21" },
        "ar",
      ),
    ).toBe("عرض اسعار رقم 0303-2026")

    expect(
      formatPrintFilename(
        { reference: "Int/0043-2027/YL/JD", issueDate: "2027-01-05" },
        "en",
      ),
    ).toBe("Offer no. 0043-2027")

    expect(
      formatPrintFilename(
        { reference: "Int/0043-2027/YL/JD", issueDate: "2027-01-05" },
        "ar",
      ),
    ).toBe("عرض اسعار رقم 0043-2027")

    expect(
      formatPrintFilename(
        { reference: "Loc/12345-2026/YL/AA", issueDate: "2026-10-21" },
        "en",
      ),
    ).toBe("Offer no. 12345-2026")
  })

  it("handles legacy references and fallbacks", () => {
    expect(
      formatPrintFilename(
        { reference: "Loc/42/YL/JD", issueDate: "2026-10-21" },
        "en",
      ),
    ).toBe("Offer no. 0042-2026")

    expect(
      formatPrintFilename(
        { reference: "Loc/42/YL/JD", issueDate: "2026-10-21" },
        "ar",
      ),
    ).toBe("عرض اسعار رقم 0042-2026")

    expect(
      formatPrintFilename(
        { reference: "3089/OCT./YL/AA", issueDate: "2026-10-21" },
        "en",
      ),
    ).toBe("Offer no. 3089-2026")

    expect(
      formatPrintFilename({ reference: "Loc/42/YL/JD", issueDate: "" }, "en"),
    ).toBe("Offer no. 0042")

    expect(
      formatPrintFilename({ reference: "bad:/name?", issueDate: "" }, "en"),
    ).toBe("Offer no. bad-name-")

    expect(formatPrintFilename({ reference: "", issueDate: "" }, "en")).toBe(
      "Offer",
    )

    expect(formatPrintFilename({ reference: "", issueDate: "" }, "ar")).toBe(
      "عرض اسعار",
    )
  })
})
