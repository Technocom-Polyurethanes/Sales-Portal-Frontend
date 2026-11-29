/** Backend detail routes have no matching page; send these records to their list. */
export function auditEntityRoute(
  route: string | null | undefined,
): string | undefined {
  if (!route) return undefined
  const path = route.split(/[?#]/, 1)[0]
  if (path.startsWith("/materials/")) return "/products"
  if (path.startsWith("/banks/")) return "/banks"
  if (path.startsWith("/users/")) return "/users"
  return route
}
