import type { Role } from "@rentflow/shared";

export type PermissionLevel = "NONE" | "READ" | "WRITE";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  /** Resolved by the API for this role, including the owner's overrides. */
  permissions: Record<string, PermissionLevel>;
}

const SESSION_COOKIE = "rentflow_session";

/**
 * Session state for the RentFlow admin.
 *
 * The session token lives in an HttpOnly cookie (`rentflow_session`) set by the
 * NestJS API through the Nuxt server proxy, so client JS can never read it.
 *
 * - SSR: the cookie is read from the incoming request and validated by calling
 *   the API directly, so protected pages render with the user already present.
 * - Client: the browser sends the cookie to the Nuxt proxy automatically.
 */
export const useAuth = () => {
  const user = useState<AuthUser | null>("auth-user", () => null);
  const initialized = useState<boolean>("auth-initialized", () => false);

  const fetchMe = async (): Promise<AuthUser | null> => {
    if (initialized.value) return user.value;

    if (import.meta.server) {
      const token = useCookie<string>(SESSION_COOKIE).value;
      if (!token) {
        user.value = null;
        initialized.value = true;
        return null;
      }
      try {
        const { apiBase } = useRuntimeConfig();
        const data = await $fetch<AuthUser>(`${apiBase}/auth/me`, {
          headers: { cookie: `${SESSION_COOKIE}=${token}` },
        });
        user.value = data;
      } catch {
        user.value = null;
      }
    } else {
      try {
        const data = await $fetch<AuthUser>("/api/auth/me");
        user.value = data;
      } catch {
        user.value = null;
      }
    }

    initialized.value = true;
    return user.value;
  };

  const login = async (email: string, password: string, turnstileToken?: string): Promise<AuthUser> => {
    const data = await $fetch<{ user: AuthUser }>("/api/auth/login", {
      method: "POST",
      body: { email, password, turnstileToken },
    });
    user.value = data.user;
    initialized.value = true;
    return data.user;
  };

  const logout = async (): Promise<void> => {
    try {
      await $fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Clear local state even if the server call fails.
    }
    user.value = null;
    initialized.value = true;
  };

  const isAuthenticated = computed(() => user.value !== null);

  return { user, initialized, fetchMe, login, logout, isAuthenticated };
};