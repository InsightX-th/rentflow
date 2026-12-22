export const roles = ["OWNER", "PROJECT_MANAGER", "SALES", "WAREHOUSE", "TECHNICIAN", "FINANCE", "CREW"] as const;
export type Role = (typeof roles)[number];

export const permissionLevels = ["NONE", "READ", "WRITE"] as const;
export type PermissionLevel = (typeof permissionLevels)[number];
export type PermissionMap = Record<string, PermissionLevel>;

export interface Subject {
  role: string;
  permissions: PermissionMap;
}

export const isRole = (role: string): role is Role => roles.some((allowed) => allowed === role);

interface ResourcePermissions {
  read: readonly Role[];
  write: readonly Role[];
  /** Resources that have no write endpoint. */
  readOnly?: boolean;
}

const projectStaff = ["PROJECT_MANAGER", "SALES"] as const;
const warehouseStaff = ["PROJECT_MANAGER", "WAREHOUSE"] as const;

/** Defaults an OWNER can override per role. Everything listed here is configurable. */
const defaults: Readonly<Record<string, ResourcePermissions>> = {
  tasks: { read: roles, write: roles },
  projects: { read: roles, write: projectStaff },
  rentals: { read: roles, write: [...projectStaff, "WAREHOUSE"] },
  equipment: { read: roles, write: warehouseStaff },
  inventory: { read: [...warehouseStaff, "TECHNICIAN"], write: warehouseStaff },
  subrentals: { read: [...warehouseStaff, "SALES", "FINANCE"], write: warehouseStaff },
  maintenance: { read: [...warehouseStaff, "TECHNICIAN"], write: ["WAREHOUSE", "TECHNICIAN"] },
  inspections: { read: [...warehouseStaff, "TECHNICIAN"], write: ["WAREHOUSE", "TECHNICIAN"] },
  team: { read: roles, write: ["PROJECT_MANAGER"] },
  transport: { read: roles, write: warehouseStaff },
  time: { read: roles, write: roles },
  customers: { read: [...projectStaff, "FINANCE"], write: projectStaff },
  suppliers: { read: [...warehouseStaff, "FINANCE"], write: warehouseStaff },
  invoices: { read: ["FINANCE", "PROJECT_MANAGER"], write: ["FINANCE"] },
  reports: { read: ["FINANCE", "PROJECT_MANAGER"], write: [], readOnly: true },
  documents: { read: [...projectStaff, "FINANCE"], write: [...projectStaff, "FINANCE"] },
  activity: { read: [], write: [], readOnly: true },
  // Asking is a POST, so using the assistant means WRITE. Its answers follow the person's other permissions.
  assistant: { read: roles, write: roles },
};

export const configurableResources = Object.entries(defaults).map(([resource, rule]) => ({
  resource, readOnly: rule.readOnly ?? false,
}));

/** Kits live in the equipment section, so one switch controls both. */
const aliases: Readonly<Record<string, string>> = { catalog: "equipment" };

/** Every signed-in role can read these; their responses are filtered per section. */
const alwaysReadable = new Set(["dashboard", "workspace"]);

/** A person's own preferences: anyone signed in, for themselves only. */
const OWN = "me";

const isLevel = (value: string): value is PermissionLevel => permissionLevels.some((level) => level === value);

export const resolvePermissions = (role: Role, overrides: readonly { resource: string; level: string }[]): PermissionMap => {
  const saved = new Map(overrides.map(({ resource, level }) => [resource, level]));
  return Object.fromEntries(Object.entries(defaults).map(([resource, rule]) => {
    if (role === "OWNER") return [resource, "WRITE"];
    const override = saved.get(resource);
    if (override !== undefined) return [resource, isLevel(override) ? override : "NONE"];
    return [resource, rule.write.includes(role) ? "WRITE" : rule.read.includes(role) ? "READ" : "NONE"];
  }));
};

export const isReadMethod = (method: string) => method === "GET" || method === "HEAD" || method === "OPTIONS";

/**
 * Never open to an AI acting for someone, neither the built-in assistant nor an app connected over MCP, not even for an OWNER:
 * sign-in, people and their rights, keys, settings of the system and of the person. A new route that touches any of these must be listed here.
 */
export const AGENT_DENIED = new Set(["auth", "users", "roles", "company", "ai-provider", "mail-settings", "me", "assistant", "sign-ins", "oauth", "mcp", ".well-known"]);
export type AgentScope = "read" | "write";

/** What a connected app may do on top of the person's own rights: never the sections above, and with "read" nothing but reading. */
export const agentMay = (pathname: string, method: string, scope: AgentScope) => {
  const [, prefix, resource] = pathname.split("/");
  return prefix === "api" && Boolean(resource) && !AGENT_DENIED.has(resource) && (scope === "write" || isReadMethod(method));
};

export const canAccess = (subject: Subject, pathname: string, method: string): boolean => {
  const [, prefix, resource, action] = pathname.split("/");
  if (prefix !== "api" || !resource) return false;
  if (resource === "auth") return action === "me" || action === "logout";
  if (subject.role === "OWNER" || resource === OWN) return true;
  if (alwaysReadable.has(resource)) return isReadMethod(method);
  // Resources outside the map (users, roles, company) stay OWNER-only and cannot be granted.
  const key = aliases[resource] ?? resource;
  const level = Object.hasOwn(subject.permissions, key) ? subject.permissions[key] : "NONE";
  return isReadMethod(method) ? level !== "NONE" : level === "WRITE";
};
