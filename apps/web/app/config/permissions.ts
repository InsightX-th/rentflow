/**
 * Client-side mirror of the API permission matrix
 * (apps/api/src/auth/permissions.ts), rendered on the settings page as a
 * reference table. The API remains the source of truth and enforces these
 * rules server-side.
 *
 * `allRoles` means every role may access (the API short-circuits OWNER and
 * the read list contains all roles). An empty array means OWNER-only.
 */
import type { Role } from "@rentflow/shared";

export interface ResourceRule {
  /** i18n key under `settings.resources.*` */
  resource: string;
  read: readonly Role[];
  write: readonly Role[];
}

export const allRoles: readonly Role[] = [
  "OWNER",
  "PROJECT_MANAGER",
  "SALES",
  "WAREHOUSE",
  "TECHNICIAN",
  "FINANCE",
  "CREW",
];

export const permissionMatrix: ResourceRule[] = [
  { resource: "dashboard", read: allRoles, write: [] },
  { resource: "equipment", read: allRoles, write: ["PROJECT_MANAGER", "WAREHOUSE"] },
  { resource: "projects", read: allRoles, write: ["PROJECT_MANAGER", "SALES"] },
  {
    resource: "rentals",
    read: allRoles,
    write: ["PROJECT_MANAGER", "SALES", "WAREHOUSE"],
  },
  {
    resource: "customers",
    read: ["PROJECT_MANAGER", "SALES", "FINANCE"],
    write: ["PROJECT_MANAGER", "SALES"],
  },
  {
    resource: "suppliers",
    read: ["PROJECT_MANAGER", "WAREHOUSE", "FINANCE"],
    write: ["PROJECT_MANAGER", "WAREHOUSE"],
  },
  {
    resource: "inventory",
    read: ["PROJECT_MANAGER", "WAREHOUSE", "TECHNICIAN"],
    write: ["PROJECT_MANAGER", "WAREHOUSE"],
  },
  {
    resource: "invoices",
    read: ["FINANCE", "PROJECT_MANAGER"],
    write: ["FINANCE"],
  },
  // users/activity: empty read+write lists → OWNER only.
  { resource: "users", read: [], write: [] },
  {
    resource: "maintenance",
    read: ["PROJECT_MANAGER", "WAREHOUSE", "TECHNICIAN"],
    write: ["WAREHOUSE", "TECHNICIAN"],
  },
  {
    resource: "inspections",
    read: ["PROJECT_MANAGER", "WAREHOUSE", "TECHNICIAN"],
    write: ["WAREHOUSE", "TECHNICIAN"],
  },
  { resource: "team", read: allRoles, write: ["PROJECT_MANAGER"] },
  { resource: "transport", read: allRoles, write: ["PROJECT_MANAGER", "WAREHOUSE"] },
  { resource: "time", read: allRoles, write: allRoles },
  { resource: "tasks", read: allRoles, write: allRoles },
  {
    resource: "documents",
    read: ["PROJECT_MANAGER", "SALES", "FINANCE"],
    write: ["PROJECT_MANAGER", "SALES", "FINANCE"],
  },
  { resource: "activity", read: [], write: [] },
  { resource: "reports", read: ["FINANCE", "PROJECT_MANAGER"], write: [] },
  {
    resource: "subrentals",
    read: ["PROJECT_MANAGER", "WAREHOUSE", "SALES", "FINANCE"],
    write: ["PROJECT_MANAGER", "WAREHOUSE"],
  },
];