/**
 * Proxy POST /api/auth/logout to the NestJS API and forward the Set-Cookie
 * header that clears the session cookie.
 */
export default defineEventHandler(async (event) => {
  const token = getSessionToken(event);

  try {
    const res = await $fetch.raw(buildApiUrl("auth/logout"), {
      method: "POST",
      headers: { ...sessionHeaders(token), ...mutationHeaders(event) },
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