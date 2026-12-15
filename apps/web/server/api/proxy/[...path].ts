export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "private, no-store");
  const path = getRouterParam(event, "path") ?? "";
  if (path.endsWith("/pdf")) {
    assertMethod(event, "GET");
    const { status, data, contentType, disposition } = await proxyBinary(
      event,
      path,
    );
    setResponseStatus(event, status);
    setHeader(event, "content-type", contentType);
    if (disposition) setHeader(event, "content-disposition", disposition);
    return data;
  }
  const { status, data } = await proxyApi(event, path);
  setResponseStatus(event, status);
  return data;
});
