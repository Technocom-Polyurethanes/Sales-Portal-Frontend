// @vitest-environment jsdom

import "fake-indexeddb/auto"

import { describe, expect, it, vi } from "vitest"

import { openChatDb } from "./db"
import { ChatEngine } from "./engine"
import { createChatStore } from "./store"
import type { SendMessageRequest } from "./types"

async function sendThrough(input: { conversationId?: string; recipientUserId?: string }) {
  const send = vi.fn((_request: SendMessageRequest) => new Promise<never>(() => {}))
  const db = await openChatDb(crypto.randomUUID())
  const engine = new ChatEngine({
    userId: "me",
    store: createChatStore(),
    db,
    transport: {} as never,
    api: { send } as never,
  })
  await engine.send({ ...input, body: "Hi" })
  await vi.waitFor(() => expect(send).toHaveBeenCalled())
  return send.mock.calls[0][0]
}

// The API rejects a request that carries both ids, or neither.
describe("ChatEngine send target", () => {
  it("sends only the conversation id in an existing chat", async () => {
    const request = await sendThrough({ conversationId: "c1", recipientUserId: "u2" })
    expect(request.conversationId).toBe("c1")
    expect(request.recipientUserId).toBeUndefined()
  })

  it("sends the recipient for the first message of a new chat", async () => {
    const request = await sendThrough({ recipientUserId: "u2" })
    expect(request.recipientUserId).toBe("u2")
    expect(request.conversationId).toBeUndefined()
  })
})
