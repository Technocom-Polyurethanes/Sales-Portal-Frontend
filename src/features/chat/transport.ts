import {
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
  type HubConnection,
} from "@microsoft/signalr"

import type { ChatHubEventName, ChatHubEvents } from "./types"

/**
 * The hub connection: an accelerator over REST, never a dependency. It reconnects with the
 * delays below (0, 2, 5, 10, 30 s, then every 30 s) and always hands SignalR the current token,
 * so a refreshed JWT is used on the next (re)connect.
 */

export type ChatConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "offline"

export const RECONNECT_DELAYS_MS = [0, 2000, 5000, 10000, 30000] as const

export function nextRetryDelay(previousRetryCount: number): number {
  return (
    RECONNECT_DELAYS_MS[Math.min(previousRetryCount, RECONNECT_DELAYS_MS.length - 1)] ??
    30000
  )
}

type Handler<E extends ChatHubEventName> = (payload: ChatHubEvents[E]) => void

export type ChatTransport = {
  start(): Promise<void>
  stop(): Promise<void>
  on<E extends ChatHubEventName>(event: E, handler: Handler<E>): () => void
  onStatus(handler: (status: ChatConnectionStatus) => void): () => void
  onReconnected(handler: () => void): () => void
  invoke(method: "Ack" | "Read", conversationId: string, seq: number): Promise<void>
  invoke(method: "Typing", conversationId: string, isTyping: boolean): Promise<void>
  getStatus(): ChatConnectionStatus
}

type Emitter = {
  on<E extends ChatHubEventName>(event: E, handler: Handler<E>): () => void
  emit<E extends ChatHubEventName>(event: E, payload: ChatHubEvents[E]): void
}

export function createEmitter(): Emitter {
  const handlers = new Map<string, Set<(payload: never) => void>>()
  return {
    on(event, handler) {
      const set = handlers.get(event) ?? new Set()
      set.add(handler as (payload: never) => void)
      handlers.set(event, set)
      return () => set.delete(handler as (payload: never) => void)
    },
    emit(event, payload) {
      for (const handler of handlers.get(event) ?? []) {
        try {
          ;(handler as (value: unknown) => void)(payload)
        } catch {
          // One failing listener must not stop the others.
        }
      }
    },
  }
}

/** SignalR calls this on every (re)connect: the current token, never a captured one. */
export function accessTokenFactory(getToken: () => string | null): () => string {
  return () => getToken() ?? ""
}

export type SignalRTransportOptions = {
  hubUrl: string
  getToken: () => string | null
  /** 30 s by default; tests inject a shorter one. */
  keepAliveMs?: number
}

export function createSignalRChatTransport(options: SignalRTransportOptions): ChatTransport {
  const emitter = createEmitter()
  const statusHandlers = new Set<(status: ChatConnectionStatus) => void>()
  const reconnectedHandlers = new Set<() => void>()
  let status: ChatConnectionStatus = "idle"
  let connection: HubConnection | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let retryCount = 0
  let running = false

  const setStatus = (next: ChatConnectionStatus) => {
    status = next
    for (const handler of [...statusHandlers]) handler(next)
  }

  const build = () => {
    const hub = new HubConnectionBuilder()
      .withUrl(options.hubUrl, {
        // Always the current token: a refresh is picked up on the next connect.
        accessTokenFactory: accessTokenFactory(options.getToken),
      })
      .withAutomaticReconnect({
        nextRetryDelayInMilliseconds: (context) =>
          nextRetryDelay(context.previousRetryCount),
      })
      .configureLogging(LogLevel.None)
      .build()

    hub.keepAliveIntervalInMilliseconds = options.keepAliveMs ?? 30_000

    for (const event of [
      "Receipt",
      "Presence",
      "Typing",
      "AnnouncementCreated",
      "AnnouncementReceipt",
    ] as const) {
      hub.on(event, (payload: never) => emitter.emit(event, payload))
    }

    // The server sends MessageCreated with two arguments (message, conversation); forwarding
    // only the first left handlers with undefined and live messages never reached the store.
    hub.on("MessageCreated", (message: never, conversation: never) =>
      emitter.emit("MessageCreated", { message, conversation } as never),
    )

    hub.onreconnecting(() => setStatus("reconnecting"))
    hub.onreconnected(() => {
      retryCount = 0
      setStatus("connected")
      for (const handler of [...reconnectedHandlers]) handler()
    })
    hub.onclose(() => {
      setStatus("offline")
      if (running) scheduleStart()
    })

    return hub
  }

  const scheduleStart = () => {
    clearTimeout(retryTimer)
    const delay = nextRetryDelay(retryCount)
    retryCount += 1
    retryTimer = setTimeout(() => void startAttempt(), delay)
  }

  const startAttempt = async () => {
    if (!running) return
    connection ??= build()
    if (connection.state !== HubConnectionState.Disconnected) return
    setStatus(retryCount === 0 ? "connecting" : "reconnecting")
    try {
      await connection.start()
      retryCount = 0
      setStatus("connected")
    } catch {
      setStatus("offline")
      if (running) scheduleStart()
    }
  }

  return {
    start() {
      if (running) return Promise.resolve()
      running = true
      retryCount = 0
      return startAttempt()
    },
    async stop() {
      running = false
      clearTimeout(retryTimer)
      if (connection) await connection.stop()
      connection = undefined
      setStatus("idle")
    },
    on(event, handler) {
      return emitter.on(event, handler)
    },
    onStatus(handler) {
      statusHandlers.add(handler)
      return () => statusHandlers.delete(handler)
    },
    onReconnected(handler) {
      reconnectedHandlers.add(handler)
      return () => reconnectedHandlers.delete(handler)
    },
    async invoke(method, ...args) {
      if (!connection || connection.state !== HubConnectionState.Connected) return
      try {
        await (connection.invoke as (method: string, ...args: unknown[]) => Promise<void>)(
          method,
          ...args,
        )
      } catch {
        // REST acks are the fallback; a lost hub call is not an error.
      }
    },
    getStatus: () => status,
  }
}

let registered: ChatTransport | undefined

export function registerChatTransport(transport: ChatTransport | undefined): void {
  registered = transport
}

/** The active transport (the mock registers its own; the real app uses SignalR). */
export function getChatTransport(): ChatTransport | undefined {
  return registered
}
