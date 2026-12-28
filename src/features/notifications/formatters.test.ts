import { describe, expect, it } from "vitest"

import type { TranslateFunction } from "../../i18n/I18nProvider"
import ar from "../../i18n/ar.json"
import en from "../../i18n/en.json"
import { translate } from "../../i18n/translate"
import { localeForLanguage } from "../../lib/formatters/locale"
import { formatNotification } from "./formatters"
import { isNotification, type Notification, type NotificationType } from "./types"

function makeNotification(
  type: NotificationType,
  overrides: Partial<Notification> = {},
): Notification {
  return {
    id: "n-1",
    type,
    actorName: "Sara",
    entityType: "offer",
    entityId: "offer-99",
    entityLabel: "Loc/0099-2026/YL/YA",
    meta: {},
    createdAt: new Date().toISOString(),
    readAt: null,
    ...overrides,
  }
}

describe("review notification formatters", () => {
  const enT: TranslateFunction = (key, params) => translate(en, en, key, params)
  const arT: TranslateFunction = (key, params) => translate(ar, en, key, params)

  const reviewTypes: NotificationType[] = [
    "offer.review_submitted",
    "offer.review_approved",
    "offer.review_changes_requested",
    "offer.review_revoked",
    "offer.admin_override",
  ]

  it("recognizes and formats review notification types in English and Arabic", () => {
    for (const type of reviewTypes) {
      const item = makeNotification(type, {
        meta: {
          note: "Check unit price",
          lock: "release",
          reason: "Urgent customer request",
        },
      })
      expect(isNotification(item)).toBe(true)

      const enOut = formatNotification(item, enT, localeForLanguage("en"))
      const arOut = formatNotification(item, arT, localeForLanguage("ar"))

      expect(enOut.title).not.toContain("notifications.types.")
      expect(enOut.description).toContain("Loc/0099-2026/YL/YA")
      expect(arOut.title).not.toContain("notifications.types.")
      expect(arOut.title).not.toBe(enOut.title)
      expect(arOut.description).toContain("Loc/0099-2026/YL/YA")
      expect(enOut.route).toBe("/offers/offer-99")
      expect(enOut.clickable).toBe(true)
    }
  })

  it("routes user admin override notifications to /users", () => {
    const item = makeNotification("offer.admin_override", {
      entityType: "user",
      entityId: "user-7",
      entityLabel: "youssef",
      meta: { lock: "user.delete_with_documents", reason: "Test account" },
    })

    const out = formatNotification(item, enT, localeForLanguage("en"))
    expect(out.route).toBe("/users")
    expect(out.description).toContain("user.delete_with_documents")
    expect(out.description).toContain("Test account")
  })
})
