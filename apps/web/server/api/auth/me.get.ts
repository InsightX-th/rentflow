/**
 * Proxy GET /api/auth/me to the NestJS API, presenting the session cookie.
 * Returns the current user or the API's 401.
 */
export default defineEventHandler(async (event) => {
  const token = getSessionToken(event);

  try {
    const res = await $fetch.raw(buildApiUrl("auth/me"), {
      headers: { ...sessionHeaders(token), ...clientHeaders(event) },
      ignoreResponseError: true,
    });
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