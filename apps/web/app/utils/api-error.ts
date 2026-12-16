/** The API explains itself in Thai; anything else gets one plain sentence. */
export const apiError = (cause: unknown, fallback = "ทำรายการไม่สำเร็จ กรุณาลองใหม่"): string => {
  const message = (cause as { data?: { message?: string | string[] } } | null)?.data?.message;
  return (Array.isArray(message) ? message[0] : message) || fallback;
};
