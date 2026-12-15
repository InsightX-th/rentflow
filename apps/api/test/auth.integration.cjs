const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { test } = require("node:test");
const { PrismaClient } = require("@prisma/client");

test("PostgreSQL sessions, role changes and sign-out", async (t) => {
  const prisma = new PrismaClient();
  const base = process.env.TEST_API_URL ?? "http://127.0.0.1:4000/api";
  assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost):\d+\/api$/);
  const email = `auth-test-${randomBytes(8).toString("hex")}@rentflow.local`;
  const password = randomBytes(24).toString("base64url");
  let ownerCookie;
  let staffCookie;
  let staffId;

  async function request(path, { method = "GET", data, cookie, origin } = {}) {
    const headers = {};
    if (data) headers["Content-Type"] = "application/json";
    if (cookie) headers.Cookie = cookie;
    if (origin) headers.Origin = origin;
    return fetch(base + path, { method, headers, body: data ? JSON.stringify(data) : undefined });
  }

  async function login(email, password) {
    const response = await request("/auth/login", { method: "POST", data: { email, password } });
    assert.equal(response.status, 200);
    const cookie = response.headers.get("set-cookie");
    assert.match(cookie, /rentflow_session=/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    return cookie.split(";")[0];
  }

  t.after(async () => {
    try {
      if (staffId) {
        await prisma.activityLog.deleteMany({ where: { entity: "USER", entityId: staffId } });
        await prisma.user.deleteMany({ where: { id: staffId, email } });
      }
      if (ownerCookie) await request("/auth/logout", { method: "POST", cookie: ownerCookie });
    } finally {
      await prisma.$disconnect();
    }
  });

  assert.equal((await request("/auth/me")).status, 401);
  assert.equal((await request("/auth/login", {
    method: "POST", data: { email, password }, origin: "https://unrelated.example",
  })).status, 403);
  assert.equal((await request("/auth/login", { method: "POST", data: { email, password } })).status, 401);
  ownerCookie = await login(process.env.RENTFLOW_OWNER_EMAIL, process.env.RENTFLOW_OWNER_PASSWORD);
  assert.equal((await (await request("/auth/me", { cookie: ownerCookie })).json()).role, "OWNER");

  const created = await request("/users", {
    method: "POST", cookie: ownerCookie, data: { email, name: "Integration Test", password, role: "CREW" },
  });
  assert.equal(created.status, 201);
  staffId = (await created.json()).id;
  staffCookie = await login(email, password);
  const crewAccess = await request("/dashboard/stats", { cookie: staffCookie });
  assert.equal(crewAccess.status, 200);
  assert.equal(Object.hasOwn(await crewAccess.json(), "receivables"), false);
  assert.equal((await request("/invoices", { cookie: staffCookie })).status, 403);
  const sessions = await prisma.session.findMany({ where: { userId: staffId } });
  assert.equal(sessions.length, 1);
  assert.notEqual(sessions[0].tokenHash, staffCookie.split("=")[1]);

  const updated = await request(`/users/${staffId}`, {
    method: "PATCH", cookie: ownerCookie, data: { role: "FINANCE" },
  });
  assert.equal(updated.status, 200);
  assert.equal((await request("/invoices", { cookie: staffCookie })).status, 200);
  assert.equal((await request("/auth/logout", { method: "POST", cookie: staffCookie })).status, 204);
  assert.equal((await request("/auth/me", { cookie: staffCookie })).status, 401);

  staffCookie = await login(email, password);
  const disabled = await request(`/users/${staffId}`, {
    method: "PATCH", cookie: ownerCookie, data: { isActive: false },
  });
  assert.equal(disabled.status, 200);
  assert.equal((await request("/auth/me", { cookie: staffCookie })).status, 401);
  assert.equal(await prisma.session.count({ where: { userId: staffId } }), 0);
});
