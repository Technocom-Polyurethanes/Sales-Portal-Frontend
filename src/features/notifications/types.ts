import type { LiveNotification } from "../../lib/live"

/** The event types shared with the backend. */
export const NOTIFICATION_TYPES = [
  "offer.created",
  "offer.revised",
  "offer.status_changed",
  "offer.deleted",
  "offer.review_submitted",
  "offer.review_approved",
  "offer.review_changes_requested",
  "offer.review_revoked",
  "offer.admin_override",
  "customer.created",
  "customer.deleted",
  "material.created",
  "material.deleted",
  "bank.created",
  "bank.deleted",
  "import.committed",
  "job.succeeded",
  "job.failed",
  "job.cancelled",
  "user.created",
  "user.deactivated",
  "user.role_changed",
] as const

export type NotificationType = typeof NOTIFICATION_TYPES[number]

export type Notification = Omit<LiveNotification, "type"> & {
  type: NotificationType
}

export type NotificationPage = {
  items: Notification[]
  totalCount: number
  unreadCount: number
  page: number
  pageSize: number
}

export function isNotification(value: LiveNotification): value is Notification {
  return (NOTIFICATION_TYPES as readonly string[]).includes(value.type)
}
