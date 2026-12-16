import { afterEach, expect, test, vi } from "vitest";
import { passedTurnstile } from "../src/auth/turnstile";

const answer = (body: unknown) => {
  const fetcher = vi.fn<(url: string, options: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify(body)));
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
};
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

test("only an explicit success from Cloudflare passes", async () => {
  vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
  const fetcher = answer({ success: true });
  expect(await passedTurnstile("token")).toBe(true);
  expect(String(fetcher.mock.calls[0]?.[1].body)).toBe("secret=secret&response=token");
  for (const body of [{ success: false }, { success: "true" }, {}]) {
    answer(body);
    expect(await passedTurnstile("token")).toBe(false);
  }
});

test("a missing token or an unreachable service is refused", async () => {
  vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
  const fetcher = answer({ success: true });
  expect(await passedTurnstile(undefined)).toBe(false);
  expect(fetcher).not.toHaveBeenCalled();
  vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
  expect(await passedTurnstile("token")).toBe(false);
});

test("without a secret, development is open and production is closed", async () => {
  vi.stubEnv("TURNSTILE_SECRET_KEY", "");
  vi.stubEnv("NODE_ENV", "development");
  expect(await passedTurnstile(undefined)).toBe(true);
  vi.stubEnv("NODE_ENV", "production");
  expect(await passedTurnstile("token")).toBe(false);
});
