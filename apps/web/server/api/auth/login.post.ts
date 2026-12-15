/**
 * Proxy POST /api/auth/login to the NestJS API and forward the Set-Cookie
 * header so the HttpOnly session cookie is stored for the Nuxt origin.
 */
export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");
  const body = await readBody(event);

  try {
    const res = await $fetch.raw(buildApiUrl("auth/login"), {
      method: "POST",
      headers: mutationHeaders(event),
      body: body as BodyInit,
      ignoreResponseError: true,
    });

    forwardSetCookies(event, res.headers);
    setResponseStatus(event, res.status);
    return res._data;
  } catch (error) {
    const statusCode =
      (error as { statusCode?: number }).statusCode ??
      (error as { status?: number }).status ??
      502;
    setResponseStatus(event, statusCode >= 400 && statusCode < 600 ? statusCode : 502);
    return {
      statusCode: statusCode >= 400 && statusCode < 600 ? statusCode : 502,
      message: "เชื่อมต่อเซิร์ฟเวอร์หลักไม่ได้ ลองใหม่อีกครั้งครับ",
    };
  }
});