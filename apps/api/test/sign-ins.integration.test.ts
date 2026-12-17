import { afterAll, beforeAll, expect, test } from "vitest";
import { startHarness, type Harness, type Row } from "./harness";

// Its own file: the API allows 10 sign-ins a minute and the harness already uses 7.
let app: Harness;
beforeAll(async () => { app = await startHarness(); });
afterAll(() => app?.stop());

test("every sign-in is kept with its address and device, for the owner only", async () => {
  const { email, password } = app.credentials("SALES");
  const login = (ip: string, agent: string, secret = password) => fetch(`${app.origin}/api/auth/login`, {
    method: "POST", headers: { "content-type": "application/json", origin: app.origin, "x-client-ip": ip, "x-client-country": "TH", "user-agent": agent },
    body: JSON.stringify({ email, password: secret }),
  });
  expect((await login("203.0.113.7", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140.0.0.0 Safari/537.36")).status).toBe(200);
  expect((await login("198.51.100.9", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) Version/18.5 Mobile/15E148 Safari/604.1")).status).toBe(200);
  expect((await login("198.51.100.10", "curl/8.5.0", "wrong-password")).status).toBe(401);

  const mine = async () => (await app.call<(Row & { user: { email: string } })[]>("sign-ins")).filter((row) => row.user.email === email);
  // A failed attempt is written after the answer is sent.
  await expect.poll(async () => (await mine()).length).toBe(4);
  expect(await mine()).toEqual(expect.arrayContaining([
    expect.objectContaining({ ip: "203.0.113.7", country: "ไทย", device: "Mac", browser: "Chrome", status: "SIGNED_IN" }),
    expect.objectContaining({ ip: "198.51.100.9", device: "iPhone", browser: "Safari", status: "SIGNED_IN" }),
    expect.objectContaining({ ip: "198.51.100.10", status: "SIGN_IN_FAILED" }),
  ]));
  for (const role of ["PROJECT_MANAGER", "SALES"] as const) await app.call("sign-ins", role, "GET", undefined, 403);
  await app.call("roles/SALES", "OWNER", "PUT", { permissions: [{ resource: "sign-ins", level: "READ" }] }, 400);
});
