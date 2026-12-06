import { describe, expect, it } from "vitest"

import { prepareBuilderDraft } from "./builderInit"
import { createEmptyDraft } from "./draft"

describe("offer idempotency key", () => {
  it("gives every new draft its own key", () => {
    const first = createEmptyDraft()
    const second = createEmptyDraft()

    expect(first.idempotencyKey).toBeTruthy()
    expect(second.idempotencyKey).toBeTruthy()
    expect(second.idempotencyKey).not.toBe(first.idempotencyKey)
  })

  it("keeps the key when the draft is prepared or restored", () => {
    const draft = createEmptyDraft({ customerId: "c-1" })
    const prepared = prepareBuilderDraft(draft, 5, undefined)

    expect(prepared.idempotencyKey).toBe(draft.idempotencyKey)
  })

  it("adds a key to an older saved draft that has none", () => {
    const legacy = { ...createEmptyDraft(), idempotencyKey: undefined }

    expect(prepareBuilderDraft(legacy, 5, undefined).idempotencyKey).toBeTruthy()
  })
})
