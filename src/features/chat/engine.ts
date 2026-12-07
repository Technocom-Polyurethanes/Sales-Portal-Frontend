import { ApiError } from "../../lib/api/types"
import { chatApi } from "./api"
import {
  cacheConversations,
  cacheMessages,
  conversationMessages,
  mergeMessages,
  readConversations,
  readDraft,
  readMeta,
  readOutbox,
  removeOutboxItem,
  saveDraft,
  saveOutboxItem,
  writeMeta,
  type ChatDatabase,
  type OutboxItem,
} from "./db"
import { applyReceipt, classifyStatus, decideRetry, highestSeq, isOpen } from "./outbox"
import { mergePresence } from "./presence"
import type { ChatStore } from "./store"
import { planReconcile } from "./sync"
import type { ChatTransport } from "./transport"
import type { ChatMessage, ConversationSummary, SendMessageRequest } from "./types"

export type SendInput = {
  conversationId?: string
  recipientUserId?: string
  body: string
  file?: File
  kind?: "text" | "image" | "document"
  offers?: { id: string; reference: string }[]
}

export type EngineDeps = {
  userId: string
  store: ChatStore
  db: ChatDatabase
  transport: ChatTransport
  api?: typeof chatApi
  isOnline?: () => boolean
}

/** Uploaded files wait in memory only until their message is sent. */
const pendingFiles = new Map<string, File>()

const nowIso = () => new Date().toISOString()

const groupKey = (item: OutboxItem) =>
  item.conversationId ?? item.recipientUserId ?? item.id

/**
 * Connects the store, the offline database and the transport. History loads are independent of
 * the composer: opening a thread reads IndexedDB first and reconciles in the background.
 */
export class ChatEngine {
  private readonly deps: EngineDeps
  private readonly unsubscribers: (() => void)[] = []
  private readonly typingTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private readonly retryTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private lastTypingSent = 0
  private flushing = false
  private flushAgain = false
  private disposed = false

  constructor(deps: EngineDeps) {
    this.deps = deps
  }

  private get api() {
    return this.deps.api ?? chatApi
  }

  private get state() {
    return this.deps.store.getState()
  }

  async init(): Promise<void> {
    this.deps.store.setState({
      userId: this.deps.userId,
      conversations: await readConversations(this.deps.db),
      outbox: await readOutbox(this.deps.db),
      loaded: true,
    })

    const transport = this.deps.transport
    this.unsubscribers.push(
      transport.onStatus((connection) => this.deps.store.setState({ connection })),
      transport.onReconnected(() => {
        void this.refreshPresence()
        void this.reconcile()
      }),
      transport.on("MessageCreated", ({ message, conversation }) =>
        void this.onMessageCreated(message, conversation),
      ),
      transport.on("Receipt", ({ conversationId, kind, upToSeq, at }) =>
        void this.onReceipt(conversationId, kind, upToSeq, at),
      ),
      transport.on("Presence", ({ userId, online }) => this.onPresence(userId, online)),
      transport.on("Typing", ({ conversationId, userId, isTyping }) =>
        this.onTyping(conversationId, userId, isTyping),
      ),
      transport.on("AnnouncementCreated", (announcement) =>
        this.deps.store.setState((state) => ({
          announcements: [announcement, ...state.announcements],
          announcementsUnread: state.announcementsUnread + 1,
        })),
      ),
    )

    await transport.start()
    await this.refreshPresence()
    await this.reconcile()

    const reconnect = () => {
      if (this.disposed) return
      // The snapshot is replaced on every reconnect: events missed while offline are lost.
      void this.refreshPresence()
      void this.reconcile()
    }
    const onVisibility = () => {
      if (document.visibilityState === "visible") reconnect()
    }
    window.addEventListener("online", reconnect)
    document.addEventListener("visibilitychange", onVisibility)
    this.unsubscribers.push(() => window.removeEventListener("online", reconnect))
    this.unsubscribers.push(() => document.removeEventListener("visibilitychange", onVisibility))
  }

  dispose(): void {
    this.disposed = true
    for (const unsubscribe of this.unsubscribers) unsubscribe()
    this.unsubscribers.length = 0
    for (const timer of this.typingTimers.values()) clearTimeout(timer)
    for (const timer of this.retryTimers.values()) clearTimeout(timer)
    this.typingTimers.clear()
    this.retryTimers.clear()
    void this.deps.transport.stop()
    this.deps.db.close()
  }

  // ------------------------------------------------------------------ reconnect

  async reconcile(): Promise<void> {
    if (this.disposed) return
    try {
      await this.runReconcile()
    } catch {
      // Background sync: offline, or the engine was disposed (database closed) mid-flight.
      // The cache keeps the app working and the next reconnect reconciles again.
    }
  }

  private async runReconcile(): Promise<void> {
    await this.flushOutbox()

    const lastSync = await readMeta(this.deps.db, "lastSync")
    let server: ConversationSummary[] = []
    try {
      server = await this.api.conversations(lastSync)
    } catch {
      return // Offline: the cache keeps working and the next reconnect retries.
    }

    await cacheConversations(this.deps.db, server)
    const cached = await readConversations(this.deps.db)
    this.deps.store.setState({ conversations: cached })

    const lastSeq: Record<string, number> = {}
    const ackedSeq: Record<string, number> = {}
    for (const conversation of cached) {
      const stored = await conversationMessages(this.deps.db, conversation.id)
      lastSeq[conversation.id] = highestSeq(stored)
      ackedSeq[conversation.id] = Number(
        (await readMeta(this.deps.db, `acked:${conversation.id}`)) ?? 0,
      )
    }

    const plan = planReconcile({ lastSeq, ackedSeq }, server)
    for (const gap of plan.gaps) {
      await this.fetchHistory(gap.conversationId, gap.after > 0 ? gap.after : undefined, gap.after > 0 ? "after" : "latest")
    }
    for (const receipt of plan.receipts) {
      await this.onReceipt(receipt.conversationId, receipt.kind, receipt.upToSeq, nowIso())
    }
    for (const ack of plan.acks) {
      await this.ackDelivered(ack.conversationId, ack.seq)
    }

    await this.loadAnnouncements()
    await writeMeta(this.deps.db, "lastSync", nowIso())
  }

  async refreshPresence(): Promise<void> {
    try {
      const snapshot = await this.api.presence()
      this.deps.store.setState({ presence: snapshot.onlineUserIds })
    } catch {
      // Presence is cosmetic: the app works without it.
    }
  }

  // ------------------------------------------------------------------ history

  async openConversation(conversationId: string): Promise<void> {
    this.deps.store.setState({ activeConversationId: conversationId })
    const stored = await this.ensureCached(conversationId)

    if (stored.length === 0) {
      await this.fetchHistory(conversationId, undefined, "latest")
    } else {
      await this.fetchHistory(conversationId, highestSeq(stored), "after")
    }

    await this.ackDelivered(conversationId, highestSeq(stored))
  }

  async loadOlder(conversationId: string): Promise<void> {
    const stored = await conversationMessages(this.deps.db, conversationId)
    if (stored.length > 0) await this.fetchHistory(conversationId, stored[0].seq, "before")
  }

  async retryHistory(conversationId: string): Promise<void> {
    const stored = await this.ensureCached(conversationId)
    if (stored.length > 0) {
      await this.fetchHistory(conversationId, highestSeq(stored), "after")
    } else {
      await this.fetchHistory(conversationId, undefined, "latest")
    }
  }

  private async ensureCached(conversationId: string): Promise<ChatMessage[]> {
    const stored = await conversationMessages(this.deps.db, conversationId)
    this.deps.store.setState((state) => ({
      messages: { ...state.messages, [conversationId]: stored },
    }))
    return stored
  }

  private async fetchHistory(
    conversationId: string,
    cursor: number | undefined,
    mode: "after" | "before" | "latest",
  ): Promise<void> {
    this.deps.store.setState((state) => ({
      historyLoading: { ...state.historyLoading, [conversationId]: true },
      historyError: { ...state.historyError, [conversationId]: false },
    }))

    try {
      const page = await this.api.messages(conversationId, {
        after: mode === "after" ? cursor : undefined,
        before: mode === "before" ? cursor : undefined,
      })
      const kept = await cacheMessages(this.deps.db, conversationId, page.items, {
        // An older page must not be trimmed away immediately at the 200 cap.
        trim: mode === "before" ? "newest" : "oldest",
      })
      this.deps.store.setState((state) => ({
        // Merge, never replace: a message that arrived while this page was in flight stays.
        messages: {
          ...state.messages,
          [conversationId]: mergeMessages(
            state.messages[conversationId] ?? [],
            kept,
            mode === "before" ? "newest" : "oldest",
          ),
        },
        // `hasMore` is about older pages: an `after` catch-up says nothing about them.
        hasMore:
          mode === "after"
            ? state.hasMore
            : { ...state.hasMore, [conversationId]: page.hasMore },
      }))
    } catch {
      this.deps.store.setState((state) => ({
        historyError: { ...state.historyError, [conversationId]: true },
      }))
    } finally {
      this.deps.store.setState((state) => ({
        historyLoading: { ...state.historyLoading, [conversationId]: false },
      }))
    }
  }

  // ------------------------------------------------------------------ hub events

  private async onMessageCreated(
    message: ChatMessage,
    conversation: ConversationSummary,
  ): Promise<void> {
    // A malformed hub payload must never take the thread down; reconcile will fetch it.
    if (!message?.conversationId || !conversation?.id) return
    const mine = this.state.outbox.find((item) => item.clientMessageId === message.clientMessageId)
    if (mine) await removeOutboxItem(this.deps.db, mine.id)

    await cacheMessages(this.deps.db, message.conversationId, [message])
    await cacheConversations(this.deps.db, [conversation])
    const stored = await conversationMessages(this.deps.db, message.conversationId)
    const outbox = await readOutbox(this.deps.db)

    this.deps.store.setState((state) => ({
      messages: { ...state.messages, [message.conversationId]: stored },
      conversations: upsert(state.conversations, conversation),
      outbox,
    }))

    if (message.senderId.toLowerCase() !== this.deps.userId.toLowerCase()) {
      await this.ackDelivered(message.conversationId, message.seq)
      // Read is decided by ThreadView (thread open, visible, focused, scrolled into view).
    }
  }

  private async onReceipt(
    conversationId: string,
    kind: "delivered" | "read",
    upToSeq: number,
    at: string,
  ): Promise<void> {
    const stored = await conversationMessages(this.deps.db, conversationId)
    // Receipts describe the peer's progress on my messages; never stamp incoming ones.
    const updated = applyReceipt(stored, upToSeq, kind, at, (message) =>
      message.senderId.toLowerCase() === this.deps.userId.toLowerCase(),
    )
    await cacheMessages(this.deps.db, conversationId, updated)

    this.deps.store.setState((state) => ({
      messages: { ...state.messages, [conversationId]: updated },
      conversations: state.conversations.map((conversation) =>
        conversation.id === conversationId
          ? kind === "read"
            ? { ...conversation, peerReadSeq: Math.max(conversation.peerReadSeq, upToSeq) }
            : { ...conversation, peerDeliveredSeq: Math.max(conversation.peerDeliveredSeq, upToSeq) }
          : conversation,
      ),
    }))
  }

  private onPresence(userId: string, online: boolean): void {
    this.deps.store.setState((state) => ({
      presence: mergePresence(state.presence, userId, online),
    }))
  }

  private onTyping(conversationId: string, userId: string, isTyping: boolean): void {
    clearTimeout(this.typingTimers.get(conversationId))
    if (!isTyping) {
      this.deps.store.setState((state) => ({
        typing: { ...state.typing, [conversationId]: { userId, until: 0 } },
      }))
      return
    }

    // Auto-expire after 5 s: a lost "stop typing" must not stick.
    this.typingTimers.set(
      conversationId,
      setTimeout(() => {
        this.deps.store.setState((state) => ({
          typing: { ...state.typing, [conversationId]: { userId, until: 0 } },
        }))
      }, 5000),
    )
    this.deps.store.setState((state) => ({
      typing: { ...state.typing, [conversationId]: { userId, until: Date.now() + 5000 } },
    }))
  }

  // ------------------------------------------------------------------ actions

  async ackDelivered(conversationId: string, seq: number): Promise<void> {
    if (seq <= 0) return
    await this.deps.transport.invoke("Ack", conversationId, seq)
    try {
      await this.api.ackDelivered(conversationId, seq)
      // Only recorded once the server has it: a failure is replayed by the next reconcile.
      await writeMeta(this.deps.db, `acked:${conversationId}`, String(seq))
    } catch {
      // Offline: planReconcile sees ackedSeq < lastSeq and acks again.
    }
  }

  async markRead(conversationId: string): Promise<void> {
    const seq = highestSeq(await conversationMessages(this.deps.db, conversationId))
    if (seq <= 0) return

    await this.deps.transport.invoke("Read", conversationId, seq)
    try {
      await this.api.ackRead(conversationId, seq)
    } catch {
      // Same as delivered: the watermark is re-sent on the next reconcile.
    }

    this.deps.store.setState((state) => ({
      conversations: state.conversations.map((conversation) =>
        conversation.id === conversationId ? { ...conversation, unreadCount: 0 } : conversation,
      ),
    }))
  }

  /** Read is only sent while the thread is open, the tab is visible and focused. */
  maybeMarkRead(conversationId: string): void {
    if (document.visibilityState !== "visible") return
    if (document.hasFocus && !document.hasFocus()) return
    void this.markRead(conversationId)
  }

  setTyping(conversationId: string, isTyping: boolean): void {
    const now = Date.now()
    if (isTyping && now - this.lastTypingSent < 3000) return
    this.lastTypingSent = now
    void this.deps.transport.invoke("Typing", conversationId, isTyping)
  }

  getDraft(conversationId: string): Promise<string> {
    return readDraft(this.deps.db, conversationId)
  }

  saveDraft(conversationId: string, text: string): Promise<void> {
    return saveDraft(this.deps.db, conversationId, text)
  }

  async loadAnnouncements(): Promise<void> {
    this.deps.store.setState({ announcementsLoading: true })
    try {
      const list = await this.api.announcements()
      this.deps.store.setState({
        announcements: list.items,
        announcementsUnread: list.unreadCount,
        announcementsLoading: false,
      })
    } catch {
      this.deps.store.setState({ announcementsLoading: false })
    }
  }

  async markAnnouncementsRead(ids?: string[]): Promise<void> {
    try {
      await this.api.markAnnouncementsRead(ids ? { ids } : { upToCreatedAt: nowIso() })
    } catch {
      // Offline: the thread marks them read again the next time it opens.
      return
    }

    this.deps.store.setState((state) => ({
      announcements: state.announcements.map((announcement) =>
        !ids || ids.includes(announcement.id)
          ? { ...announcement, readAt: announcement.readAt ?? nowIso() }
          : announcement,
      ),
      announcementsUnread: ids ? Math.max(0, state.announcementsUnread - ids.length) : 0,
    }))
  }

  // ------------------------------------------------------------------ outbox

  async send(input: SendInput): Promise<void> {
    const kind =
      input.kind ??
      (input.file ? (input.file.type.startsWith("image/") ? "image" : "document") : "text")
    const item: OutboxItem = {
      id: crypto.randomUUID(),
      clientMessageId: crypto.randomUUID(),
      conversationId: input.conversationId,
      recipientUserId: input.recipientUserId,
      kind,
      body: input.body.trim() || undefined,
      offerIds: input.offers?.map((offer) => offer.id),
      offerLabels: input.offers,
      localFile: input.file
        ? { name: input.file.name, type: input.file.type, size: input.file.size }
        : undefined,
      state: "queued",
      attempts: 0,
      createdAt: new Date().toISOString(),
    }
    if (input.file) pendingFiles.set(item.id, input.file)

    await saveOutboxItem(this.deps.db, item)
    this.deps.store.setState((state) => ({ outbox: [...state.outbox, item] }))
    void this.flushOutbox()
  }

  async retryOutbox(itemId: string): Promise<void> {    const item = this.state.outbox.find((entry) => entry.id === itemId)
    if (!item) return
    const next: OutboxItem = { ...item, state: "queued", attempts: 0, errorCode: undefined }
    await this.updateOutbox(next)
    void this.flushOutbox()
  }

  async discardOutbox(itemId: string): Promise<void> {
    pendingFiles.delete(itemId)
    await removeOutboxItem(this.deps.db, itemId)
    this.deps.store.setState((state) => ({
      outbox: state.outbox.filter((entry) => entry.id !== itemId),
    }))
  }

  /** False when the item was discarded while an upload was in flight. */
  private async updateOutbox(item: OutboxItem): Promise<boolean> {
    if (!this.state.outbox.some((entry) => entry.id === item.id)) return false
    await saveOutboxItem(this.deps.db, item)
    this.deps.store.setState((state) => ({
      outbox: state.outbox.map((entry) => (entry.id === item.id ? item : entry)),
    }))
    return true
  }

  private async flushOutbox(): Promise<void> {
    if (this.flushing) {
      // A send arrived while a flush was awaiting the network: run once more when it ends.
      this.flushAgain = true
      return
    }
    this.flushing = true
    try {
      do {
        this.flushAgain = false
        const items = await readOutbox(this.deps.db)
        const groups = new Map<string, OutboxItem[]>()
        for (const item of items.filter(isOpen)) {
          const list = groups.get(groupKey(item)) ?? []
          list.push(item)
          groups.set(groupKey(item), list)
        }

        for (const group of groups.values()) {
          // Only the oldest item goes: a later message never overtakes an earlier one.
          const head = group.sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]
          if (head.state === "queued") await this.processItem(head)
        }
      } while (this.flushAgain)
    } finally {
      this.flushing = false
    }
  }

  private async processItem(item: OutboxItem): Promise<void> {
    let current = item
    try {
      if (current.localFile && !current.attachmentId) {
        current = { ...current, state: "uploading", uploadProgress: 0 }
        if (!(await this.updateOutbox(current))) return

        const file = pendingFiles.get(current.id)
        if (!file) throw new ApiError("The file is gone.", 400)
        const uploaded = await this.api.uploadAttachment(file, file.name, {
          onProgress: (loaded, total) => {
            void this.updateOutbox({
              ...current,
              uploadProgress: total > 0 ? Math.round((loaded / total) * 100) : 0,
            })
          },
        })
        current = { ...current, attachmentId: uploaded.id }
      }

      current = { ...current, state: "sending", attempts: current.attempts + 1 }
      if (!(await this.updateOutbox(current))) return

      const request: SendMessageRequest = {
        conversationId: current.conversationId,
        // The API wants exactly one target: the recipient only starts a new chat. The item keeps
        // both locally, so messages stuck from before are fixed by Retry.
        recipientUserId: current.conversationId ? undefined : current.recipientUserId,
        clientMessageId: current.clientMessageId,
        kind: current.kind,
        body: current.body,
        attachmentId: current.attachmentId,
        offerIds: current.offerIds,
      }
      const response = await this.api.send(request)

      // A new chat gets its conversation id here; items queued behind it adopt it too.
      await this.adoptConversation(current, response.conversation, response.message)
      await removeOutboxItem(this.deps.db, current.id)
      pendingFiles.delete(current.id)
      this.deps.store.setState((state) => ({
        outbox: state.outbox.filter((entry) => entry.id !== current.id),
      }))
      // Drain the rest of this conversation in order instead of waiting for the next trigger.
      this.flushAgain = true
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0
      const code = error instanceof ApiError ? error.code : undefined
      const kind = classifyStatus(status)
      const decision = decideRetry(current.attempts, kind, status === 429 ? 60_000 : undefined)
      await this.updateOutbox({
        ...current,
        state: decision.action === "fail" ? "failed" : "queued",
        errorCode: code ?? (kind === "network" ? "chat.network" : "chat.unknown"),
        errorMessage: error instanceof Error ? error.message : undefined,
      })

      if (decision.action === "retry") {
        const timer = setTimeout(() => {
          this.retryTimers.delete(current.id)
          void this.flushOutbox()
        }, decision.delayMs)
        this.retryTimers.set(current.id, timer)
      }
    }
  }

  private async adoptConversation(
    item: OutboxItem,
    conversation: ConversationSummary,
    message: ChatMessage,
  ): Promise<void> {
    await cacheMessages(this.deps.db, conversation.id, [message])
    await cacheConversations(this.deps.db, [conversation])

    for (const entry of await readOutbox(this.deps.db)) {
      if (entry.id !== item.id && !entry.conversationId &&
          entry.recipientUserId === item.recipientUserId) {
        await saveOutboxItem(this.deps.db, { ...entry, conversationId: conversation.id })
      }
    }

    const stored = await conversationMessages(this.deps.db, conversation.id)
    const outbox = await readOutbox(this.deps.db)
    this.deps.store.setState((state) => ({
      conversations: upsert(state.conversations, conversation),
      messages: { ...state.messages, [conversation.id]: stored },
      outbox,
    }))
  }
}

function upsert(
  conversations: ConversationSummary[],
  conversation: ConversationSummary,
): ConversationSummary[] {
  const rest = conversations.filter((entry) => entry.id !== conversation.id)
  return [conversation, ...rest].sort((a, b) =>
    (b.lastMessageAt ?? "").localeCompare(a.lastMessageAt ?? ""),
  )
}
