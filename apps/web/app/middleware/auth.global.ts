import { maySee, navItemFor } from "~/config/navigation";

/**
 * Global route guard.
 *
 * Ensures the session is resolved before rendering (on the server via the
 * HttpOnly cookie, on the client via the payload), then redirects unauthenticated
 * visitors to /login and authenticated visitors away from /login.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  const publicRoutes = ["/login", "/book"];
  const isPublic = publicRoutes.includes(to.path);

  const { user, fetchMe } = useAuth();
  await fetchMe();

  if (!user.value && !isPublic) {
    return navigateTo(`/login?redirect=${encodeURIComponent(to.fullPath)}`);
  }

  if (import.meta.server && user.value) {
    useResponseHeader("Cache-Control").value = "private, no-store";
  }

  if (user.value && to.path === "/login") {
    return navigateTo("/dashboard");
  }

  const entry = navItemFor(to.path);
  if (user.value && entry && !maySee(entry, useCan().can)) return navigateTo("/dashboard");
});