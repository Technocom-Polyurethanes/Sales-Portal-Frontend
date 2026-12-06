import type { ConversationSummary } from "./types"

/**
 * Reconnect reconciliation, as a pure plan so it can be tested without a server:
 *
 *   1. flush the outbox
 *   2. GET /conversations?updatedSince=<meta.lastSync>
 *   3. fetch `after=<local seq>` for every conversation whose lastSeq is ahead
 *   4. catch up ticks from the summary watermarks
 *   5. fetch newer announcements
 *   6. Ack everything received
 */

export type LocalConversationState = {
  /** Highest seq stored (or known from the summary) per conversation. */
  lastSeq: Record<string, number>
  /** Highest seq already acked per conversation. */
  ackedSeq: Record<string, number>
}

export type SyncPlan = {
  flushOutbox: boolean
  fetchAnnouncements: boolean
  conversations: ConversationSummary[]
  gaps: { conversationId: string; after: number }[]
  receipts: {
    conversationId: string
    kind: "delivered" | "read"
    upToSeq: number
  }[]
  acks: { conversationId: string; seq: number }[]
}

export function planReconcile(
  local: LocalConversationState,
  server: ConversationSummary[],
): SyncPlan {
  const gaps: SyncPlan["gaps"] = []
  const receipts: SyncPlan["receipts"] = []
  const acks: SyncPlan["acks"] = []

  for (const conversation of server) {
    const localSeq = local.lastSeq[conversation.id] ?? 0
    if (conversation.lastSeq > localSeq) {
      // 0 means "nothing cached": the caller loads the latest page instead.
      gaps.push({ conversationId: conversation.id, after: localSeq })
    }

    // The client stamps every own message up to the range; repeats are idempotent.
    if (conversation.peerDeliveredSeq > 0) {
      receipts.push({
        conversationId: conversation.id,
        kind: "delivered",
        upToSeq: conversation.peerDeliveredSeq,
      })
    }
    if (conversation.peerReadSeq > 0) {
      receipts.push({
        conversationId: conversation.id,
        kind: "read",
        upToSeq: conversation.peerReadSeq,
      })
    }

    const acked = local.ackedSeq[conversation.id] ?? 0
    if (localSeq > acked) {
      acks.push({ conversationId: conversation.id, seq: localSeq })
    }
  }

  return {
    flushOutbox: true,
    fetchAnnouncements: true,
    conversations: server,
    gaps,
    receipts,
    acks,
  }
}
