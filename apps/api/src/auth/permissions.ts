export const roles = ["OWNER", "PROJECT_MANAGER", "SALES", "WAREHOUSE", "TECHNICIAN", "FINANCE", "CREW"] as const;
export type Role = (typeof roles)[number];

export const isRole = (role: string): role is Role => {
  return roles.some((allowed) => allowed === role);
};

interface ResourcePermissions {
  read: readonly Role[];
  write: readonly Role[];
}

const projectStaff = ["PROJECT_MANAGER", "SALES"] as const;
const warehouseStaff = ["PROJECT_MANAGER", "WAREHOUSE"] as const;

const permissions: Readonly<Record<string, ResourcePermissions>> = {
  dashboard: { read: roles, write: [] },
  equipment: { read: roles, write: warehouseStaff },
  catalog: { read: roles, write: warehouseStaff },
  projects: { read: roles, write: projectStaff },
  rentals: { read: roles, write: [...projectStaff, "WAREHOUSE"] },
  customers: { read: [...projectStaff, "FINANCE"], write: projectStaff },
  suppliers: { read: [...warehouseStaff, "FINANCE"], write: warehouseStaff },
  inventory: { read: [...warehouseStaff, "TECHNICIAN"], write: warehouseStaff },
  invoices: { read: ["FINANCE", "PROJECT_MANAGER"], write: ["FINANCE"] },
  users: { read: [], write: [] },
  maintenance: { read: [...warehouseStaff, "TECHNICIAN"], write: ["WAREHOUSE", "TECHNICIAN"] },
  inspections: { read: [...warehouseStaff, "TECHNICIAN"], write: ["WAREHOUSE", "TECHNICIAN"] },
  team: { read: roles, write: ["PROJECT_MANAGER"] },
  transport: { read: roles, write: warehouseStaff },
  time: { read: roles, write: roles },
  tasks: { read: roles, write: roles },
  documents: { read: [...projectStaff, "FINANCE"], write: [...projectStaff, "FINANCE"] },
  activity: { read: [], write: [] },
  workspace: { read: roles, write: [] },
  "booking-requests": { read: projectStaff, write: projectStaff },
  reports: { read: ["FINANCE", "PROJECT_MANAGER"], write: [] },
  subrentals: { read: [...warehouseStaff, "SALES", "FINANCE"], write: warehouseStaff },
};

export const isReadMethod = (method: string) => {
  return method === "GET" || method === "HEAD" || method === "OPTIONS";
};

export const canAccess = (role: Role, pathname: string, method: string) => {
  const [, prefix, resource, action] = pathname.split("/");
  if (prefix !== "api" || !resource) return false;
  if (resource === "auth") return action === "me" || action === "logout";
  if (role === "OWNER") return true;
  if (resource === "dashboard" && action === "revenue-trend") return role === "FINANCE" || role === "PROJECT_MANAGER";
  const rules = Object.hasOwn(permissions, resource) ? permissions[resource] : undefined;
  return rules?.[isReadMethod(method) ? "read" : "write"].includes(role) ?? false;
};
