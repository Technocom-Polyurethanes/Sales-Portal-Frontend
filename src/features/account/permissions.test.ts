import { describe, expect, it } from "vitest"

import { normalizeRole, roleCan, ROLES, type Permission } from "./permissions"

const ALL: Permission[] = [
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
]

const allowed = (role: Parameters<typeof roleCan>[0]) =>
  ALL.filter((permission) => roleCan(role, permission))

describe("role permissions", () => {
  it("gives the admin everything", () => {
    expect(allowed("Admin")).toEqual(ALL)
  })

  it("lets sales write and delete offers and POs, view reviews, and create/delete catalogue records", () => {
    expect(allowed("Sales")).toEqual([
      "offers.write",
      "offers.delete",
      "po.write",
      "po.delete",
      "reviews.view",
      "catalog.create",
      "catalog.delete",
    ])
  })

  it("keeps offers read only for the accountant, who can import and manage the catalogue", () => {
    expect(allowed("Accountant")).toEqual([
      "catalog.create",
      "catalog.edit",
      "catalog.delete",
      "import.use",
    ])
  })

  it("grants only review permissions to the reviewer", () => {
    expect(allowed("Reviewer")).toEqual(["reviews.view", "reviews.act"])
  })

  it("only the admin sees the users screen", () => {
    expect(ROLES.filter((role) => roleCan(role, "users.manage"))).toEqual([
      "Admin",
    ])
  })

  it("grants nothing to a missing or unknown role", () => {
    expect(allowed(undefined)).toEqual([])
    expect(allowed(normalizeRole("SalesUser"))).toEqual([])
  })

  it("reads the role name the API sends, ignoring case and spaces", () => {
    expect(normalizeRole("admin")).toBe("Admin")
    expect(normalizeRole(" Accountant ")).toBe("Accountant")
    expect(normalizeRole("Sales")).toBe("Sales")
    expect(normalizeRole("reviewer")).toBe("Reviewer")
    expect(normalizeRole(0)).toBe("Admin")
    expect(normalizeRole(1)).toBe("Sales")
    expect(normalizeRole(2)).toBe("Accountant")
    expect(normalizeRole(3)).toBe("Reviewer")
    expect(normalizeRole(99)).toBeUndefined()
    expect(normalizeRole(undefined)).toBeUndefined()
  })
})
