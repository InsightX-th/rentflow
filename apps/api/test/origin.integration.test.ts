import { request as send, type IncomingHttpHeaders } from "node:http";
import { afterAll, beforeAll, expect, test } from "vitest";
import { startHarness, type Harness } from "./harness";

// Through the built web app, because that is what other sites and visitors reach.
let app: Harness;
let cookie: string;
const from = (ip: string) => ({ "cf-connecting-ip": ip });
const login = (ip: string, secret?: string) => {
  const { email, password } = app.credentials("OWNER");
  return fetch(`${app.origin}/api/auth/login`, {
    method: "POST", headers: { "content-type": "application/json", origin: app.origin, ...from(ip) }, body: JSON.stringify({ email, password: secret ?? password }),
  });
};
beforeAll(async () => {
  app = await startHarness({ web: true });
  cookie = ((await login("192.0.2.1")).headers.get("set-cookie") ?? "").split(";")[0];
});
afterAll(() => app?.stop());

// Not fetch: Node's own overwrites sec-fetch-mode.
const get = (path: string, headers: Record<string, string>, method = "GET") => new Promise<{ status?: number; headers: IncomingHttpHeaders; text: string }>((done, fail) => {
  send(app.origin + path, { method, headers: { cookie, ...from("192.0.2.1"), ...headers } }, (response) => {
    let text = "";
    response.setEncoding("utf8").on("data", (part: string) => { text += part; }).on("end", () => done({ status: response.statusCode, headers: response.headers, text }));
  }).on("error", fail).end();
});

test("another website cannot use a visitor's session", async () => {
  for (const site of ["cross-site", "same-site"]) {
    for (const path of ["/api/proxy/customers", "/api/auth/me", "/api/proxy/customers/x/pdf"]) {
      for (const mode of ["cors", "no-cors"]) expect((await get(path, { "sec-fetch-site": site, "sec-fetch-mode": mode })).status).toBe(403);
    }
    expect((await get("/api/auth/logout", { "sec-fetch-site": site, "sec-fetch-mode": "navigate" }, "POST")).status).toBe(403);
    // A link from a chat still opens, signed in, including what the page loads while rendering.
    expect((await get("/api/proxy/customers", { "sec-fetch-site": site, "sec-fetch-mode": "navigate" })).status).toBe(200);
    const page = await get("/customers", { "sec-fetch-site": site, "sec-fetch-mode": "navigate" });
    expect(page.status).toBe(200);
    expect(page.text).toContain(app.credentials("OWNER").email);
  }
  for (const headers of [{ "sec-fetch-site": "same-origin" }, { "sec-fetch-site": "none" }, {}]) expect((await get("/api/proxy/customers", headers as Record<string, string>)).status).toBe(200);
  const { headers } = await get("/api/proxy/customers", { origin: "https://other.example" });
  expect(headers["access-control-allow-origin"]).toBeUndefined();
  expect(headers["cross-origin-resource-policy"]).toBe("same-origin");
  expect((await get("/login", {})).headers["content-security-policy"]).toBe("frame-ancestors 'self'");
});

test("one visitor using up a limit does not lock out the others", async () => {
  const guesses = await Promise.all(Array.from({ length: 12 }, () => login("203.0.113.66", "wrong-password")));
  expect(guesses.map(({ status }) => status).sort()).toEqual([...Array<number>(10).fill(401), 429, 429]);
  expect((await login("198.51.100.5")).status).toBe(200);

  const flood = await Promise.all(Array.from({ length: 310 }, () => fetch(`${app.origin}/api/auth/me`, { headers: from("203.0.113.66") })));
  expect(flood.some(({ status }) => status === 429)).toBe(true);
  expect((await get("/api/auth/me", {})).status).toBe(200);
  expect((await get("/customers", {})).text).toContain(app.credentials("OWNER").email);
});
