import type { OutboxItem } from "./db"

/**
 * The send queue. It is a pure state machine so the ordering and retry rules can be tested
 * without timers or a network:
 *
 *   queued -> uploading (attachments, with progress) -> sending -> sent
 *          -> delivered (2 grey ticks) -> read (2 blue ticks)
 *   any step -> failed (retry / delete controls)
 */

export const AUTO_RETRY_DELAYS_MS = [2000, 5000, 15000] as const

export type SendErrorKind = "network" | "rate-limited" | "validation"

/** One retry decision: wait, wait for the browser to be online, or stop and show the reason. */
export type RetryDecision =
  | { action: "retry"; delayMs: number }
  | { action: "wait-online" }
  | { action: "fail" }

/**
 * Network failures and 5xx retry with backoff (then wait for `online`); 429 honors Retry-After
 * once; 400/413/415 and every other 4xx stop at once with the specific reason.
 */
export function classifyStatus(status: number): SendErrorKind {
  if (status === 0) return "network"
  if (status === 429) return "rate-limited"
  if (status >= 500) return "network"
  if (status >= 400) return "validation"
  return "network"
}

export function decideRetry(
  attempts: number,
  kind: SendErrorKind,
  retryAfterMs?: number,
): RetryDecision {
  if (kind === "validation") return { action: "fail" }
  if (kind === "rate-limited") {
    return attempts <= 1 && retryAfterMs !== undefined
      ? { action: "retry", delayMs: retryAfterMs }
      : { action: "fail" }
  }

  return attempts <= AUTO_RETRY_DELAYS_MS.length
    ? { action: "retry", delayMs: AUTO_RETRY_DELAYS_MS[Math.max(0, attempts - 1)] }
    : { action: "wait-online" }
}

const OPEN_STATES: OutboxItem["state"][] = [
  "queued",
  "uploading",
  "sending",
  "failed",
]

export function isOpen(item: OutboxItem): boolean {
  return OPEN_STATES.includes(item.state)
}

/**
 * The next item to send in one conversation, or undefined while an earlier item is still
 * retrying: a later message must never overtake an earlier one.
 */
export function nextSendable(
  items: OutboxItem[],
  conversationId: string,
): OutboxItem | undefined {
  const ordered = items
    .filter(
      (item) =>
        item.conversationId === conversationId &&
        (item.state === "queued" || item.state === "sending" || item.state === "uploading"),
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  return ordered[0]
}

/** True when a newer item exists for the same conversation: the UI shows a pending hint. */
export function hasBlockedBehind(items: OutboxItem[], item: OutboxItem): boolean {
  const sameConversation = items.filter(
    (other) =>
      other.id !== item.id &&
      other.createdAt > item.createdAt &&
      (other.conversationId === item.conversationId ||
        (other.recipientUserId && other.recipientUserId === item.recipientUserId)),
  )
  return sameConversation.length > 0
}

/** Stamps ticks on every own message up to a receipt range (per-message ticks). */
export function applyReceipt<T extends { seq: number; deliveredAt?: string | null; readAt?: string | null }>(
  messages: T[],
  upToSeq: number,
  kind: "delivered" | "read",
  at: string,
  shouldStamp: (message: T) => boolean = () => true,
): T[] {
  return messages.map((message) => {
    if (message.seq > upToSeq || !shouldStamp(message)) return message
    if (kind === "delivered") {
      return message.deliveredAt ? message : { ...message, deliveredAt: at }
    }
    return {
      ...message,
      deliveredAt: message.deliveredAt ?? at,
      readAt: message.readAt ?? at,
    }
  })
}

/** Highest seq the client has seen in a conversation: what an `Ack` reports. */
export function highestSeq(messages: { seq: number }[]): number {
  return messages.reduce((max, message) => Math.max(max, message.seq), 0)
}
