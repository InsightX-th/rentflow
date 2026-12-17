/** Equipment photos are stored under a random key and never change, so the browser may keep them. */
const IMAGE_PATH = /^equipment\/[^/]+\/images\/[^/]+$/;

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "private, no-store");
  const path = getRouterParam(event, "path") ?? "";
  if (getMethod(event) === "GET" && IMAGE_PATH.test(path)) {
    const { status, data, contentType } = await proxyBinary(event, path);
    setResponseStatus(event, status);
    setHeader(event, "content-type", contentType);
    setHeader(event, "x-content-type-options", "nosniff");
    if (status === 200) setHeader(event, "Cache-Control", "private, max-age=86400");
    return data;
  }
  if (getRequestHeader(event, "content-type")?.startsWith("multipart/form-data")) {
    const { status, data } = await proxyUpload(event, path);
    setResponseStatus(event, status);
    return data;
  }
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
