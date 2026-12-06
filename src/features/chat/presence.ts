/** Presence is only a set of online ids: no last seen, no away state, nothing persisted. */

export function mergePresence(
  online: string[],
  userId: string,
  isOnline: boolean,
): string[] {
  const present = online.includes(userId)
  if (isOnline === present) return online
  return isOnline ? [...online, userId] : online.filter((id) => id !== userId)
}

export function isOnline(online: string[], userId: string | undefined): boolean {
  return userId !== undefined && online.includes(userId)
}
