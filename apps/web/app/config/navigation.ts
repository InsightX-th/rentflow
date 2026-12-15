import type { Role } from "@rentflow/shared";
import { permissionMatrix } from "./permissions";

export interface NavItem {
  /** i18n key under `nav.*` */
  key: string;
  icon: string;
  to: string;
  /** Roles allowed to see this item. Omit = visible to every role. OWNER always sees all. */
  roles?: Role[];
}

export interface NavSection {
  /** i18n key for the section label */
  key: string;
  items: NavItem[];
}

const operationNav = (key: string, path: string, resource: string, icon: string): NavItem => {
  return { key: `nav.${key}`, to: `/${path}`, icon: `solar:${icon}-linear`,
    roles: [...(permissionMatrix.find(rule => rule.resource === resource)?.read ?? [])] };
};

const operationItems: NavItem[] = [
  operationNav("tasks", "tasks", "tasks", "check-circle"),
  { key: "nav.bookingRequests", to: "/booking-requests", icon: "solar:calendar-check-linear",
    roles: ["OWNER", "PROJECT_MANAGER", "SALES"] },
  operationNav("warehouse", "warehouse", "inventory", "box"),
  operationNav("scanner", "scanner", "inventory", "qr-code"),
  operationNav("rfid", "rfid", "inventory", "scanner"),
  operationNav("subrentals", "subrentals", "subrentals", "calendar-check"),
  operationNav("maintenance", "maintenance", "maintenance", "settings"),
  operationNav("inspections", "inspections", "inspections", "shield-check"),
  operationNav("crew", "crew", "team", "users-group-two-rounded"),
  operationNav("transport", "transport", "transport", "case"),
  operationNav("time", "time", "time", "history"),
  operationNav("suppliers", "suppliers", "suppliers", "users-group-two-rounded"),
];

/**
 * Role-aware navigation. Visibility mirrors the API's permission matrix
 * (apps/api/src/auth/permissions.ts): a page is linked only when the user's
 * role may read that resource.
 */
export const navigation: NavSection[] = [
  {
    key: "nav.overview",
    items: [{ key: "nav.dashboard", icon: "solar:widget-2-linear", to: "/dashboard" }],
  },
  {
    key: "nav.workspace",
    items: [
      { key: "nav.projects", icon: "solar:case-linear", to: "/projects" },
      { key: "nav.catalog", icon: "solar:speaker-linear", to: "/catalog" },
      {
        key: "nav.inventory",
        icon: "solar:box-linear",
        to: "/inventory",
        roles: ["PROJECT_MANAGER", "WAREHOUSE", "TECHNICIAN"],
      },
      {
        key: "nav.customers",
        icon: "solar:users-group-two-rounded-linear",
        to: "/customers",
        roles: ["PROJECT_MANAGER", "SALES", "FINANCE"],
      },
      {
        key: "nav.invoices",
        icon: "solar:bill-linear",
        to: "/invoices",
        roles: ["FINANCE", "PROJECT_MANAGER"],
      },
      {
        key: "nav.rentals",
        icon: "solar:calendar-check-linear",
        to: "/rentals",
      },
      {
        key: "nav.quotations",
        icon: "solar:document-text-linear",
        to: "/rentals/quotations",
      },
      {
        key: "nav.contracts",
        icon: "solar:shield-check-linear",
        to: "/rentals/contracts",
      },
      {
        key: "nav.planning",
        icon: "solar:layers-linear",
        to: "/planning",
      },
      {
        key: "nav.timeline",
        icon: "solar:history-linear",
        to: "/timeline",
      },
      {
        key: "nav.loadout",
        icon: "solar:truck-linear",
        to: "/scanner/loadout",
        roles: ["PROJECT_MANAGER", "WAREHOUSE"],
      },
    ],
  },
  {
    key: "nav.operations",
    items: operationItems,
  },
  {
    key: "nav.system",
    items: [
      operationNav("audit", "audit", "activity", "document-text"),
      {
        key: "nav.reports",
        icon: "solar:chart-linear",
        to: "/reports",
        roles: ["FINANCE", "PROJECT_MANAGER"],
      },
      {
        key: "nav.documents",
        icon: "solar:folder-linear",
        to: "/documents",
        roles: ["PROJECT_MANAGER", "SALES", "FINANCE"],
      },
      {
        key: "nav.settings",
        icon: "solar:settings-linear",
        to: "/settings",
        roles: ["OWNER"],
      },
    ],
  },
];

/** Filter the navigation to the sections/items a role may access. */
export const visibleNavigation = (role: Role | undefined): NavSection[] => {
  if (!role) return [];
  return navigation
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) =>
          role === "OWNER" || !item.roles || item.roles.includes(role),
      ),
    }))
    .filter((section) => section.items.length > 0);
};