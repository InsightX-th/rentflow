import { Readable } from "node:stream";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { proxyUpload } from "../server/utils/api";

const token = "a".repeat(43);
const contentType = "multipart/form-data; boundary=photos";
const request = (parts: string[] = []) => ({
  node: { req: Readable.from(parts.map((part) => Buffer.from(part))) },
}) as unknown as Parameters<typeof proxyUpload>[0];

beforeEach(() => {
  vi.stubGlobal("assertMethod", vi.fn());
  vi.stubGlobal("getCookie", () => token);
  vi.stubGlobal("useRuntimeConfig", () => ({ apiBase: "http://api.example.test/api" }));
  vi.stubGlobal("getQuery", () => ({}));
  vi.stubGlobal("getRequestHeader", (_event: unknown, name: string) => name === "content-type" ? contentType : undefined);
  vi.stubGlobal("getRequestIP", () => undefined);
  vi.stubGlobal("getMethod", () => "PUT");
  vi.stubGlobal("createError", (details: { statusCode: number; message: string }) => Object.assign(new Error(details.message), details));
});

afterEach(() => vi.unstubAllGlobals());

test("forwards multipart chunks and preserves the upload response", async () => {
  const raw = vi.fn(async (_url: string, options: { body: AsyncIterable<Buffer> }) => {
    const chunks: Buffer[] = [];
    for await (const chunk of options.body) chunks.push(chunk);
    expect(chunks.map(String)).toEqual(["--photos\r\n", "photo data", "\r\n--photos--\r\n"]);
    return { status: 200, _data: { id: "product" } };
  });
  vi.stubGlobal("$fetch", { raw });

  await expect(proxyUpload(request(["--photos\r\n", "photo data", "\r\n--photos--\r\n"]), "equipment/products/product"))
    .resolves.toEqual({ status: 200, data: { id: "product" } });
  expect(raw).toHaveBeenCalledWith("http://api.example.test/api/equipment/products/product", expect.objectContaining({
    method: "PUT", headers: { "content-type": contentType, cookie: `rentflow_session=${token}` }, retry: false,
  }));
});

test("rejects an upload without a session cookie before reading the request", async () => {
  vi.stubGlobal("getCookie", () => undefined);
  const raw = vi.fn();
  vi.stubGlobal("$fetch", { raw });
  await expect(proxyUpload(request(), "equipment/products")).rejects.toMatchObject({ statusCode: 401 });
  expect(raw).not.toHaveBeenCalled();
});
