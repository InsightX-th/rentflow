import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, expect, test } from "vitest";
import { startHarness, type Harness, type Row } from "./harness";

let app: Harness;
beforeAll(async () => { app = await startHarness(); });
afterAll(() => app?.stop());

test("sessions are required and cross-origin logins are refused", async () => {
  expect((await app.request("/api/auth/me")).status).toBe(401);
  const response = await fetch(`${app.origin}/api/auth/login`, {
    method: "POST", headers: { "content-type": "application/json", origin: "https://unrelated.example" },
    body: JSON.stringify({ email: "a@example.test", password: "wrong-password" }),
  });
  expect(response.status).toBe(403);
});

test("role changes, sign-out and deactivation apply to live sessions", async () => {
  const email = `auth-${app.key}@example.test`;
  const password = randomBytes(24).toString("base64url");
  const staff = await app.call("users", "OWNER", "POST", { email, name: "Integration Test", password, role: "CREW" });
  const login = async () => {
    const response = await app.request("/api/auth/login", undefined, "POST", { email, password });
    expect(response.status).toBe(200);
    return (response.headers.get("set-cookie") ?? "").split(";")[0];
  };
  const get = async (path: string, cookie: string, method = "GET") =>
    (await fetch(`${app.origin}/api${path}`, { method, headers: { cookie } })).status;

  let cookie = await login();
  expect(await get("/invoices", cookie)).toBe(403);
  const [session] = await app.db.session.findMany({ where: { userId: staff.id } });
  expect(session.tokenHash).not.toBe(cookie.split("=")[1]);

  await app.call(`users/${staff.id}`, "OWNER", "PATCH", { role: "FINANCE" });
  expect(await get("/invoices", cookie)).toBe(200);
  expect(await get("/auth/logout", cookie, "POST")).toBe(204);
  expect(await get("/auth/me", cookie)).toBe(401);

  cookie = await login();
  await app.call(`users/${staff.id}`, "OWNER", "PATCH", { isActive: false });
  expect(await get("/auth/me", cookie)).toBe(401);
  expect(await app.db.session.count({ where: { userId: staff.id } })).toBe(0);
});

test("password changes revoke existing sessions and require the new password", async () => {
  const email = `password-change-${app.key}@example.test`;
  const password = randomBytes(24).toString("base64url");
  const newPassword = randomBytes(24).toString("base64url");
  const user = await app.call("users", "OWNER", "POST", { email, name: "Password Change Test", password, role: "CREW" });
  const login = (password: string) => fetch(`${app.origin}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-client-ip": "192.0.2.10" },
    body: JSON.stringify({ email, password }),
  });
  const session = await login(password);
  expect(session.status).toBe(200);
  const cookie = session.headers.get("set-cookie")!.split(";")[0];

  await app.call(`users/${user.id}`, "OWNER", "PATCH", { password: newPassword });
  expect((await fetch(`${app.origin}/api/auth/me`, { headers: { cookie } })).status).toBe(401);
  expect((await login(password)).status).toBe(401);
  expect((await login(newPassword)).status).toBe(200);
});

test("the owner decides what a role can see, and nobody else can", async () => {
  const save = (level: string, resource = "customers") => ({ permissions: [{ resource, level }] });
  try {
    await app.call("customers", "SALES");
    await app.call("roles/SALES", "OWNER", "PUT", save("NONE"));
    await app.call("customers", "SALES", "GET", undefined, 403);
    const me = await app.call<{ permissions: Record<string, string> }>("auth/me", "SALES");
    expect(me.permissions.customers).toBe("NONE");
    await app.call("roles/SALES", "OWNER", "PUT", save("READ"));
    await app.call("customers", "SALES");
    await app.call("customers", "SALES", "POST", { name: "Blocked" }, 403);

    await app.call("roles/SALES", "SALES", "PUT", save("WRITE"), 403);
    await app.call("roles", "PROJECT_MANAGER", "GET", undefined, 403);
    await app.call("company", "PROJECT_MANAGER", "GET", undefined, 403);
    await app.call("roles/OWNER", "OWNER", "PUT", save("NONE"), 400);
    await app.call("roles/SALES", "OWNER", "PUT", save("WRITE", "users"), 400);
    await app.call("roles/SALES", "OWNER", "PUT", save("WRITE", "activity"), 400);

    await app.call("roles/CREW", "OWNER", "PUT", { permissions: ["projects", "rentals", "team", "transport"].map((resource) => ({ resource, level: "NONE" })) });
    expect(await app.call<Row[]>("dashboard/upcoming", "CREW")).toEqual([]);
    const overview = await app.call<{ next: Row | null; trips: Row[] }>("dashboard/overview", "CREW");
    expect([overview.next, overview.trips]).toEqual([null, []]);
    await app.call("workspace/kpis/quotations", "CREW", "GET", undefined, 403);
  } finally {
    await app.db.rolePermission.deleteMany();
  }
});

test("revoking invoice access updates search, alerts and dashboard in the same session", async () => {
  const number = "PRIVATE-" + app.key;
  const customer = await app.db.customer.create({ data: { name: "Test account" } });
  const invoice = await app.db.invoice.create({ data: {
    number, customerId: customer.id, status: "SENT", dueDate: new Date(Date.now() - 5 * 86_400_000),
    subtotal: 150, vat: 0, total: 150,
  } });
  const search = () => app.call<Row[]>(`workspace/search?q=${number}`, "FINANCE");
  const alerts = () => app.call<Row[]>("workspace/alerts", "FINANCE");
  try {
    expect(await search()).toContainEqual(expect.objectContaining({ id: invoice.id }));
    expect(await alerts()).toContainEqual(expect.objectContaining({ id: "invoice:" + invoice.id }));
    expect(await app.call("dashboard/stats", "FINANCE")).toHaveProperty("receivables");
    await app.call("roles/FINANCE", "OWNER", "PUT", { permissions: [{ resource: "invoices", level: "NONE" }] });
    await app.call("invoices/" + invoice.id, "FINANCE", "GET", undefined, 403);
    expect(await search()).toEqual([]);
    expect(await alerts()).not.toContainEqual(expect.objectContaining({ id: "invoice:" + invoice.id }));
    expect(await app.call("dashboard/stats", "FINANCE")).not.toHaveProperty("receivables");
  } finally {
    await app.db.rolePermission.deleteMany({ where: { role: "FINANCE", resource: "invoices" } });
    await app.db.invoice.delete({ where: { id: invoice.id } });
    await app.db.customer.delete({ where: { id: customer.id } });
  }
});

test("revenue trends require reports access, including after permission changes", async () => {
  await app.call("dashboard/revenue-trend", "CREW", "GET", undefined, 403);
  expect(await app.call<unknown[]>("dashboard/revenue-trend", "FINANCE")).toHaveLength(6);
  try {
    await app.call("roles/FINANCE", "OWNER", "PUT", { permissions: [{ resource: "reports", level: "NONE" }] });
    await app.call("dashboard/revenue-trend", "FINANCE", "GET", undefined, 403);
  } finally {
    await app.db.rolePermission.deleteMany({ where: { role: "FINANCE", resource: "reports" } });
  }
});

test("company details are validated before they reach documents", async () => {
  const company = { nameTh: "บริษัท ทดสอบ จำกัด", nameEn: "", taxId: "0105500000000", branch: "สำนักงานใหญ่", address: "กรุงเทพฯ", phone: "02-000-0000", email: "", website: "", logo: null, banks: [{ name: "ธนาคารทดสอบ", account: "000-0-00000-0" }] };
  expect(await app.call("company", "OWNER", "PUT", company)).toMatchObject({ nameTh: company.nameTh, banks: company.banks });
  await app.call("company", "OWNER", "PUT", { ...company, taxId: "123" }, 400);
  await app.call("company", "OWNER", "PUT", { ...company, logo: "data:text/html;base64,PHN2Zz4=" }, 400);
  await app.call("company", "OWNER", "PUT", { ...company, logo: 'data:image/png;base64,AA"onerror="x' }, 400);
  expect(await app.call("workspace/brand", "CREW")).toMatchObject({ name: company.nameTh });
});

test("every KPI page answers", async () => {
  for (const page of ["tasks", "quotations", "contracts", "customers", "suppliers", "invoices", "subrentals", "maintenance", "inspections", "transport", "time", "activity", "warehouse"]) {
    const values = Object.values(await app.call<Record<string, number>>(`workspace/kpis/${page}`));
    expect(values.every(Number.isFinite), page).toBe(true);
  }
  await app.call("workspace/kpis/constructor", "OWNER", "GET", undefined, 404);
});

test("inappropriate words are refused wherever they are typed", async () => {
  const response = await app.request("/api/customers", "OWNER", "POST", { name: "ไอ้บ้า" });
  expect(response.status).toBe(400);
  expect(((await response.json()) as { message: string }).message).toContain("คำที่ไม่เหมาะสม");
  await app.call("customers", "OWNER", "POST", { name: "บ้านพัทยา", notes: "รอชำระหนี้ค่ามัดจำ" });
});

test("date filters use whole days in Thailand on every list", async () => {
  const customer = await app.db.customer.create({ data: { name: "Range" } });
  const project = await app.db.project.create({ data: {
    code: `RANGE-${app.key}`, name: "Range", customerId: customer.id, startDate: new Date("2031-05-09T18:00:00Z"), endDate: new Date("2031-05-11T03:00:00Z"),
  } });
  const found = async (query: string) =>
    (await app.call<{ items: Row[] }>(`projects?search=RANGE-${app.key}&${query}`)).items.map((row) => row.id);
  // 18:00 UTC on the 9th is already the 10th in Bangkok.
  expect(await found("from=2031-05-09&to=2031-05-09")).toEqual([]);
  expect(await found("from=2031-05-10&to=2031-05-10")).toEqual([project.id]);
  expect(await found("from=2031-05-11&to=2031-05-20")).toEqual([project.id]);
  expect(await found("from=2031-05-12&to=2031-05-20")).toEqual([]);

  for (const path of ["projects", "rentals", "rentals/quotations", "rentals/contracts", "invoices", "invoices/payments", "tasks", "subrentals", "maintenance", "inspections", "team", "transport", "time", "activity", "sign-ins"]) {
    await app.call(`${path}?from=2031-05-01&to=2031-05-31`);
    for (const bad of ["from=2031-05-01", "from=2031-05-31&to=2031-05-01", "from=2031-13-01&to=2031-13-02"]) {
      await app.call(`${path}?${bad}`, "OWNER", "GET", undefined, 400);
    }
  }
});
