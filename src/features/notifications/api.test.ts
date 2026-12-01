// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest"

import { registerTransport } from "../../lib/api/transport"

import { notificationsApi } from "./api"

describe("notificationsApi", () => {
  it("deletes a single notification and clears the inbox with DELETE", async () => {
    const transport = vi.fn(async () => undefined)
    registerTransport(transport)

    await notificationsApi.delete("n1")
    await notificationsApi.clearAll()

    expect(transport).toHaveBeenNthCalledWith(1, "/notifications/n1", {
      method: "DELETE",
    })
    expect(transport).toHaveBeenNthCalledWith(2, "/notifications/clear-all", {
      method: "DELETE",
    })
  })
})
