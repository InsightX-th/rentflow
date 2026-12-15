/**
 * Hides UI the user cannot use. The permissions come from the API with the
 * session, and the API enforces them again on every request.
 */
export const useCan = () => {
  const { user } = useAuth();

  const can = (resource: string, action: "read" | "write" = "read"): boolean => {
    if (!user.value) return false;
    if (user.value.role === "OWNER") return true;
    const level = user.value.permissions[resource] ?? "NONE";
    return action === "write" ? level === "WRITE" : level !== "NONE";
  };

  return { can };
};
