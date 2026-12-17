/**
 * Turns away browser requests that another website makes to our API. SameSite=Lax is not enough:
 * the other subdomains of our domain count as the same site, so their requests carry the session.
 * Opening a link is allowed (a PDF link in a chat, or a page rendered after one), because the
 * site holding the link cannot read what opens. Programs do not send this header; they need a session.
 */
export default defineEventHandler((event) => {
  if (!event.path.startsWith("/api/")) return;
  const site = getRequestHeader(event, "sec-fetch-site");
  if (site !== "cross-site" && site !== "same-site") return;
  if (getMethod(event) === "GET" && getRequestHeader(event, "sec-fetch-mode") === "navigate") return;
  throw createError({ statusCode: 403, message: "ไม่อนุญาตให้เว็บไซต์อื่นเรียกใช้ระบบนี้" });
});
