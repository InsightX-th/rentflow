import { afterAll, beforeAll, expect, test } from "vitest";
import { startHarness, type Harness, type Row } from "./harness";

// Its own file: the API allows 10 sign-ins a minute and the harness already uses 7.
let app: Harness;
beforeAll(async () => {
  app = await startHarness();
  // Earlier files leave their people signed in, and the list shows 50 places a page: an idle place here would fall off it.
  await app.db.session.deleteMany({ where: { userId: { notIn: [...app.ids.values()] } } });
});
afterAll(() => app?.stop());

test("every sign-in is kept with its address and device, for the owner only", async () => {
  const { email, password } = app.credentials("SALES");
  const login = (ip: string, agent: string, secret = password) => fetch(`${app.origin}/api/auth/login`, {
    method: "POST", headers: { "content-type": "application/json", origin: app.origin, "x-client-ip": ip, "x-client-country": "TH", "user-agent": agent },
    body: JSON.stringify({ email, password: secret }),
  });
  expect((await login("203.0.113.7", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140.0.0.0 Safari/537.36")).status).toBe(200);
  const agent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) Version/18.5 Mobile/15E148 Safari/604.1";
  const phone = await login("198.51.100.9", agent);
  expect(phone.status).toBe(200);
  expect((await login("198.51.100.10", "curl/8.5.0", "wrong-password")).status).toBe(401);

  const mine = async () => (await app.call<(Row & { user: { email: string } })[]>("sign-ins")).filter((row) => row.user.email === email);
  // A failed attempt is written after the answer is sent.
  await expect.poll(async () => (await mine()).length).toBe(4);
  expect(await mine()).toEqual(expect.arrayContaining([
    expect.objectContaining({ ip: "203.0.113.7", country: "ไทย", device: "Mac", browser: "Chrome", status: "SIGNED_IN" }),
    expect.objectContaining({ ip: "198.51.100.9", device: "iPhone", browser: "Safari", status: "SIGNED_IN" }),
    expect.objectContaining({ ip: "198.51.100.10", status: "SIGN_IN_FAILED" }),
  ]));

  // Signed in now: the failed attempt is not there, and one account on two addresses is two rows.
  const active = async () => (await app.call<(Row & { ip: string; user: { email: string } })[]>("sign-ins/active")).filter((row) => row.user.email === email && row.ip !== "127.0.0.1");
  expect((await active()).map(({ ip, device, status }) => [ip, device, status]).sort()).toEqual([["198.51.100.9", "iPhone", "IN_USE"], ["203.0.113.7", "Mac", "IN_USE"]]);
  expect(JSON.stringify(await active())).not.toMatch(/token/i);
  // A second session in the same place adds nothing; one that moves shows its new address; silence shows as idle.
  await app.db.session.create({ data: { tokenHash: "same-place", userId: app.ids.get("SALES") ?? "", ip: "198.51.100.9", userAgent: agent, expiresAt: new Date(Date.now() + 60_000) } });
  expect(await active()).toHaveLength(2);
  const cookie = (phone.headers.get("set-cookie") ?? "").split(";")[0];
  const use = (headers: Record<string, string>, path = "me", method = "GET") => fetch(`${app.origin}/api/auth/${path}`, { method, headers: { cookie, ...headers } });
  await use({ "x-client-ip": "192.0.2.44", "user-agent": agent });
  await expect.poll(async () => (await active()).map((row) => row.ip).sort()).toEqual(["192.0.2.44", "198.51.100.9", "203.0.113.7"]);
  await use({});
  await app.db.session.updateMany({ where: { ip: "203.0.113.7" }, data: { lastSeenAt: new Date(Date.now() - 600_000) } });
  expect((await active()).find((row) => row.ip === "203.0.113.7")?.status).toBe("IDLE");
  expect((await use({}, "logout", "POST")).status).toBe(204);
  expect((await active()).map((row) => row.ip).sort()).toEqual(["198.51.100.9", "203.0.113.7"]);

  for (const role of ["PROJECT_MANAGER", "SALES"] as const) await app.call("sign-ins", role, "GET", undefined, 403);
  await app.call("sign-ins/active", "PROJECT_MANAGER", "GET", undefined, 403);
  await app.call("roles/SALES", "OWNER", "PUT", { permissions: [{ resource: "sign-ins", level: "READ" }] }, 400);
});
