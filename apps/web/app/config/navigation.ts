export interface NavItem {
  /** i18n key under `nav.*` */
  key: string;
  icon: string;
  to: string;
  /** Section the role must be able to read. "owner" = OWNER only; omitted = everyone. */
  resource?: string;
  /** Key in the /workspace/badges response. */
  badge?: string;
}

export interface NavSection {
  key: string;
  items: NavItem[];
}

const item = (key: string, to: string, icon: string, resource?: string, badge?: string): NavItem =>
  ({ key: `nav.${key}`, to, icon: `solar:${icon}-linear`, resource, badge });

export const navigation: NavSection[] = [
  {
    key: "nav.overview",
    items: [item("dashboard", "/dashboard", "widget-2"), item("tasks", "/tasks", "checklist-minimalistic", "tasks", "tasks")],
  },
  {
    key: "nav.projectGroup",
    items: [
      item("projects", "/projects", "folder-with-files", "projects"),
      item("rentals", "/rentals", "calendar-mark", "rentals"),
      item("planning", "/planning", "clipboard-list", "rentals"),
      item("timeline", "/timeline", "sort-by-time", "rentals"),
      item("quotations", "/quotations", "document-text", "rentals", "quotations"),
      item("contracts", "/contracts", "document-add", "rentals"),
      item("bookingRequests", "/booking-requests", "inbox-in", "booking-requests"),
    ],
  },
  {
    key: "nav.stockGroup",
    items: [
      item("catalog", "/catalog", "box-minimalistic", "equipment"),
      item("inventory", "/inventory", "garage", "inventory"),
      item("warehouse", "/warehouse", "transfer-horizontal", "inventory"),
      item("scanner", "/scanner", "scanner", "inventory"),
      item("rfid", "/rfid", "podcast", "inventory"),
      item("loadout", "/scanner/loadout", "stopwatch", "rentals"),
      item("subrentals", "/subrentals", "hand-shake", "subrentals"),
      item("maintenance", "/maintenance", "sledgehammer", "maintenance", "maintenance"),
      item("inspections", "/inspections", "clipboard-check", "inspections"),
    ],
  },
  {
    key: "nav.resourceGroup",
    items: [
      item("crew", "/crew", "users-group-two-rounded", "team"),
      item("transport", "/transport", "delivery", "transport"),
      item("time", "/time", "clock-circle", "time"),
    ],
  },
  {
    key: "nav.partnerGroup",
    items: [item("customers", "/customers", "buildings", "customers"), item("suppliers", "/suppliers", "shop", "suppliers")],
  },
  {
    key: "nav.financeGroup",
    items: [item("invoices", "/invoices", "bill-list", "invoices", "invoices"), item("reports", "/reports", "chart-2", "reports")],
  },
  {
    key: "nav.system",
    items: [
      item("documents", "/documents", "folder-open", "documents"),
      item("audit", "/audit", "history", "activity"),
      item("settings", "/settings", "settings", "owner"),
    ],
  },
];

const items = navigation.flatMap((section) => section.items);

/** The menu entry a path belongs to; the longest match wins (/scanner/loadout over /scanner). */
export const navItemFor = (path: string): NavItem | undefined =>
  items.filter(({ to }) => path === to || path.startsWith(`${to}/`)).sort((a, b) => b.to.length - a.to.length)[0];

export const maySee = (entry: NavItem, can: (resource: string) => boolean): boolean =>
  // "owner" is never in the permission map, so only the OWNER shortcut in `can` passes it.
  !entry.resource || can(entry.resource);
