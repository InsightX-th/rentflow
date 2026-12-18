import type { H3Event } from "h3";
import { Readable } from "node:stream";

/** Name of the HttpOnly session cookie set by the NestJS API. */
export const SESSION_COOKIE = "rentflow_session";
// Matches the nginx request-body limit for product photo uploads.
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

/** Base URL of the NestJS API (server-side only, from runtimeConfig). */
export const getApiBase = (): string => {
  const config = useRuntimeConfig();
  return String(config.apiBase || "http://127.0.0.1:4300/api").replace(/\/+$/, "");
};

/** Read the session token from the incoming request cookie. */
export const getSessionToken = (event: H3Event): string | undefined => {
  return getCookie(event, SESSION_COOKIE) || undefined;
};

/** Build an absolute API URL, appending non-empty query params. */
export const buildApiUrl = (
  path: string,
  query?: Record<string, unknown>,
): string => {
  const cleanPath = path.replace(/^\/+/, "");
  const base = new URL(`${getApiBase()}/`);
  const url = new URL(`${base.href}${cleanPath}`);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) {
    throw createError({ statusCode: 400, statusMessage: "Invalid API path" });
  }
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
};

/** Headers that present the session cookie to the API. */
export const sessionHeaders = (token: string | undefined): Record<string, string> => {
  return token ? { cookie: `${SESSION_COOKIE}=${token}` } : {};
};

export const mutationHeaders = (event: H3Event): Record<string, string> => {
  const origin = getRequestHeader(event, "origin");
  return origin ? { origin } : {};
};

/**
 * Who is asking, for the request limits, the sign-in history and the list of people signed in. The API sees only this server, so the visitor's
 * address has to be passed on. Behind the tunnel nginx sees a connector, not the visitor:
 * Cloudflare's header comes first and nginx's is for visits from the local network.
 */
export const clientHeaders = (event: H3Event): Record<string, string> => {
  const headers = {
    "x-client-ip": getRequestHeader(event, "cf-connecting-ip") ?? getRequestHeader(event, "x-real-ip") ?? getRequestIP(event),
    "x-client-country": getRequestHeader(event, "cf-ipcountry"),
    "user-agent": getRequestHeader(event, "user-agent"),
    "sec-ch-ua-model": getRequestHeader(event, "sec-ch-ua-model"),
  };
  return Object.fromEntries(Object.entries(headers).filter((entry): entry is [string, string] => Boolean(entry[1])));
};

/**
 * Forward a request to the NestJS API, preserving method, query, body and the
 * session cookie. Returns the API status code and parsed body.
 */
export const proxyApi = async (
  event: H3Event,
  path: string,
  method?: string,
): Promise<{ status: number; data: unknown }> => {
  const m = (method ?? getMethod(event)).toUpperCase();
  const token = getSessionToken(event);
  const url = buildApiUrl(path, getQuery(event) as Record<string, unknown>);

  let body: unknown;
  if (["POST", "PATCH", "PUT", "DELETE"].includes(m)) {
    try {
      body = await readBody(event);
    } catch {
      body = undefined;
    }
  }

  try {
    const res = await $fetch.raw(url, {
      method: m as "GET",
      headers: { ...sessionHeaders(token), ...mutationHeaders(event), ...clientHeaders(event) },
      body: body as BodyInit,
      ignoreResponseError: true,
    });
    return { status: res.status, data: res._data };
  } catch (error) {
    // API unreachable or network failure.
    const statusCode =
      (error as { statusCode?: number }).statusCode ??
      (error as { status?: number }).status ??
      502;
    return {
      status: statusCode >= 400 && statusCode < 600 ? statusCode : 502,
      data: {
        statusCode: statusCode >= 400 && statusCode < 600 ? statusCode : 502,
        message: "เชื่อมต่อเซิร์ฟเวอร์หลักไม่ได้ ลองใหม่อีกครั้งครับ",
      },
    };
  }
};

/**
 * Forward multipart bytes with backpressure so Nuxt never buffers the whole upload.
 */
export const proxyUpload = async (
  event: H3Event,
  path: string,
): Promise<{ status: number; data: unknown }> => {
  assertMethod(event, ["POST", "PATCH", "PUT", "DELETE"]);
  const token = getSessionToken(event);
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw createError({ statusCode: 401, message: "กรุณาเข้าสู่ระบบ" });
  }
  const url = buildApiUrl(path, getQuery(event) as Record<string, unknown>);
  const tooLarge = () => createError({ statusCode: 413, message: "ข้อมูลอัปโหลดต้องไม่เกิน 100 MB" });
  if (Number(getRequestHeader(event, "content-length")) > MAX_UPLOAD_BYTES) throw tooLarge();

  let limitExceeded = false;
  const request = event.node.req;
  const body = Readable.from((async function* () {
    let size = 0;
    for await (const chunk of request.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > MAX_UPLOAD_BYTES) {
        limitExceeded = true;
        throw tooLarge();
      }
      yield chunk;
    }
  })());
  try {
    const res = await $fetch.raw(url, {
      method: getMethod(event) as "POST",
      headers: {
        ...sessionHeaders(token), ...mutationHeaders(event), ...clientHeaders(event),
        "content-type": getRequestHeader(event, "content-type") ?? "",
      },
      body: body as unknown as BodyInit,
      ignoreResponseError: true,
      retry: false,
      redirect: "error",
    });
    return { status: res.status, data: res._data };
  } catch {
    if (limitExceeded) throw tooLarge();
    return { status: 502, data: { statusCode: 502, message: "เชื่อมต่อเซิร์ฟเวอร์หลักไม่ได้ ลองใหม่อีกครั้งครับ" } };
  } finally {
    body.destroy();
  }
};

/** Copy Set-Cookie headers from an API response onto the Nuxt response. */
export const forwardSetCookies = (event: H3Event, headers: Headers): void => {
  const getSetCookie = (headers as Headers & { getSetCookie?: () => string[] })
    .getSetCookie;
  const cookies = typeof getSetCookie === "function" ? getSetCookie.call(headers) : [];
  for (const cookie of cookies) {
    appendHeader(event, "set-cookie", cookie);
  }
};

/**
 * Forward a GET request to the NestJS API and return the raw response bytes
 * (used for binary payloads such as PDFs), plus the upstream content type and
 * disposition headers so the caller can pass them through unchanged.
 */
export const proxyBinary = async (
  event: H3Event,
  path: string,
): Promise<{ status: number; data: Uint8Array; contentType: string; disposition: string | null }> => {
  const token = getSessionToken(event);
  const url = buildApiUrl(path, getQuery(event) as Record<string, unknown>);
  try {
    const res = await $fetch.raw(url, {
      method: "GET",
      headers: { ...sessionHeaders(token), ...clientHeaders(event) },
      responseType: "arrayBuffer",
      ignoreResponseError: true,
    });
    return {
      status: res.status,
      data: new Uint8Array(res._data as ArrayBuffer),
      contentType: String(res.headers.get("content-type") ?? "application/octet-stream"),
      disposition: res.headers.get("content-disposition"),
    };
  } catch {
    return {
      status: 502,
      data: new Uint8Array(),
      contentType: "application/json",
      disposition: null,
    };
  }
};
