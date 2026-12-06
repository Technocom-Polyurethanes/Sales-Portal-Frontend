/**
 * Fields added by the audit-actor-and-insights backend are optional: an older
 * API may omit any of them and the screen simply renders less detail.
 */
export type SystemDatabaseStatus = {
  status: string
  latencyMs: number
  latencyHistory?: number[]
  serverVersion?: string | null
  sizeBytes?: number | null
  connectionsUsed?: number | null
  connectionsMax?: number | null
  pendingMigrations?: number | null
  lastMigration?: string | null
}

export type SystemLiveStatus = {
  state: string
  disabled: boolean
  pollingFallback: boolean
  changes: string
  notifications: string
  changesLastEventAt?: string | null
  notificationsLastEventAt?: string | null
  reconnectCount?: number | null
  lastError?: string | null
}

export type SystemRealtime = {
  connectedClients?: number
  notificationQueueDepth?: number
  dropped?: number
}

export type SystemAudit = {
  rowsTotal?: number
  queueDepth?: number
  dropped?: number
  lastWriteAt?: string | null
  retentionDays?: number
}

export type SystemJob = {
  name: string
  lastRunAt?: string | null
  durationMs?: number | null
  result?: string | null
  nextRunAt?: string | null
}

export type SystemQueue = {
  queued?: number
  running?: number
  retrying?: number
  failed?: number
  succeeded?: number
  oldestQueuedAgeSeconds?: number
  lastWorkerHeartbeatAt?: string
  workerDegraded?: boolean
}

export type SystemSecurity = {
  failedSignIns24h?: number
  lastFailedSignInAt?: string | null
  activeUsers?: number
  inactiveUsers?: number
}

export type SystemData = {
  offers?: number
  customers?: number
  materials?: number
  activeUsers?: number
}

/** Job DTO for the admin job queue list. */
export type AdminJobDto = {
  id: string
  type: string
  status: "Queued" | "Running" | "Succeeded" | "Failed" | "Cancelled" | "Retrying" | "Interrupted"
  progressPercent: number
  progressMessage?: string | null
  errorCode?: string | null
  errorMessage?: string | null
  attempt: number
  maxAttempts: number
  resumable: boolean
  cancelRequested: boolean
  canCancel: boolean
  canRetry: boolean
  result?: Record<string, unknown> | null
  createdAt: string
  queuedAt: string
  startedAt?: string | null
  finishedAt?: string | null
  nextAttemptAt: string
  userId: string
  userName?: string
}

export type SystemStatus = {
  status: string
  checkedAt: string
  version: string
  environment: string
  uptimeSeconds: number
  startedAt?: string | null
  commit?: string | null
  apiVersion?: string | null
  database: SystemDatabaseStatus
  live: SystemLiveStatus
  realtime?: SystemRealtime
  audit?: SystemAudit
  jobs?: SystemJob[]
  queue?: SystemQueue
  security?: SystemSecurity
  data?: SystemData
}
