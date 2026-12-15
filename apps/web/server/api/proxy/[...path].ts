/**
 * Generic proxy: forwards any /api/proxy/<path> request to the NestJS API,
 * preserving method, query string, JSON body and the session cookie.
 * Used by the web app for all data endpoints (projects, equipment, etc.).
 * Paths ending in /pdf are forwarded as binary (raw bytes + upstream headers).
 */
export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "private, no-store");
  const path = getRouterParam(event, "path") ?? "";
  if (path.endsWith("/pdf")) {
    assertMethod(event, "GET");
    const { status, data, contentType, disposition } = await proxyBinary(event, path);
    setResponseStatus(event, status);
    setHeader(event, "content-type", contentType);
    if (disposition) setHeader(event, "content-disposition", disposition);
    return data;
  }
  const { status, data } = await proxyApi(event, path);
  setResponseStatus(event, status);
  return data;
});