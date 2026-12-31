/**
 * The role matrix of the workspace. The API enforces the same rules (see `Policies.cs` in the
 * backend); this copy only decides what to show, so a user never sees a button that would end
 * in a "forbidden" error. Keep the two in step.
 *
 * Admin       everything.
 * Sales       create and delete offers & POs; view review queue; view, create and delete customers, materials and banks.
 * Accountant  data import and every catalogue feature including deletion; offers & POs are read only.
 * Reviewer    view documents and review queue; approve, request changes, or revoke reviews.
 */

export type Role = "Admin" | "Sales" | "Accountant" | "Reviewer"

export const ROLES: readonly Role[] = [
  "Admin",
  "Sales",
  "Accountant",
  "Reviewer",
]

export type Permission =
  | "offers.write"
  | "offers.delete"
  | "po.write"
  | "po.delete"
  | "reviews.view"
  | "reviews.act"
  | "catalog.create"
  | "catalog.edit"
  | "catalog.delete"
  | "import.use"
  | "users.manage"
  | "audit.view"
  | "system.view"

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  Admin: [
    "offers.write",
    "offers.delete",
    "po.write",
    "po.delete",
    "reviews.view",
    "reviews.act",
    "catalog.create",
    "catalog.edit",
    "catalog.delete",
    "import.use",
    "users.manage",
    "audit.view",
    "system.view",
  ],

  Sales: [
    "offers.write",
    "offers.delete",
    "po.write",
    "po.delete",
    "reviews.view",
    "catalog.create",
    "catalog.delete",
  ],

  Accountant: [
    "catalog.create",
    "catalog.edit",
    "catalog.delete",
    "import.use",
  ],

  Reviewer: ["reviews.view", "reviews.act"],
}

/** The role named by the API, or undefined for a missing or unknown value. */
export function normalizeRole(
  value: string | number | undefined | null,
): Role | undefined {
  if (typeof value === "number" && Number.isInteger(value)) {
    return ROLES[value]
  }
  if (typeof value !== "string") return undefined
  return ROLES.find(
    (role) => role.toLowerCase() === value.trim().toLowerCase(),
  )
}

/** Whether a role holds a permission. An unknown role holds none. */
export function roleCan(
  role: Role | undefined,
  permission: Permission,
): boolean {
  return role !== undefined && ROLE_PERMISSIONS[role].includes(permission)
}
