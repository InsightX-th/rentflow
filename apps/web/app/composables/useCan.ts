import type { Role } from "@rentflow/shared";
import { permissionMatrix } from "~/config/permissions";

/**
 * Client-side mirror of the API permission matrix
 * (apps/api/src/auth/permissions.ts). Used only to hide UI the user cannot
 * access — the API remains the source of truth and will reject unauthorized
 * calls regardless.
 */
const WRITE: Partial<Record<string, readonly Role[]>> = {
  projects: ["PROJECT_MANAGER", "SALES"],
  equipment: ["PROJECT_MANAGER", "WAREHOUSE"],
  inventory: ["PROJECT_MANAGER", "WAREHOUSE"],
  customers: ["PROJECT_MANAGER", "SALES"],
  invoices: ["FINANCE"],
  // Rentals (bookings, quotations, contracts) live under the `rentals`
  // resource in the API permission matrix.
  rentals: ["PROJECT_MANAGER", "SALES", "WAREHOUSE"],
  users: ["OWNER"],
};

const READ: Partial<Record<string, readonly Role[]>> = {
  customers: ["PROJECT_MANAGER", "SALES", "FINANCE"],
  inventory: ["PROJECT_MANAGER", "WAREHOUSE", "TECHNICIAN"],
  invoices: ["FINANCE", "PROJECT_MANAGER"],
  // Every role may read rentals (OWNER short-circuits earlier).
  rentals: [
    "PROJECT_MANAGER",
    "SALES",
    "WAREHOUSE",
    "TECHNICIAN",
    "FINANCE",
    "CREW",
  ],
  // Reports aggregate finance data; the documents hub aggregates
  // quotations/contracts (open) plus invoices (finance roles only).
  reports: ["FINANCE", "PROJECT_MANAGER"],
  documents: ["PROJECT_MANAGER", "SALES", "FINANCE"],
  users: ["OWNER"],
};

export const useCan = () => {
  const { user } = useAuth();

  const can = (resource: string, action: "read" | "write" = "read"): boolean => {
    const role = user.value?.role as Role | undefined;
    if (!role) return false;
    if (role === "OWNER") return true;
    const table = action === "write" ? WRITE : READ;
    return (table[resource] ?? permissionMatrix.find(rule => rule.resource === resource)?.[action])?.includes(role) ?? false;
  };

  return { can };
};
