const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { resolve } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { test } = require("node:test");
const { PrismaClient } = require("@prisma/client");
const { hash } = require("bcryptjs");

test("operations through Nuxt, Nest and PostgreSQL", async (t) => {
  const database = new URL(process.env.DATABASE_URL ?? "");
  assert.match(database.hostname, /^(127\.0\.0\.1|localhost)$/);
  assert.equal(database.pathname, "/rentflow_workflow_test");
  const scratch = process.env.RENTFLOW_TEST_SCRATCH;
  assert.ok(scratch);
  const origin = "http://127.0.0.1:4319";
  const db = new PrismaClient();
  const env = { PATH: process.env.PATH, HOME: scratch, TMPDIR: scratch, DATABASE_URL: database.href, WEB_ORIGIN: origin };
  const api = spawn(process.execPath, [resolve("dist/src/main.js")], {
    cwd: scratch, env: { ...env, PORT: "4320" }, stdio: "inherit",
  });
  const web = spawn(process.execPath, [resolve("../web/.output/server/index.mjs")], {
    cwd: scratch, env: { ...env, PORT: "4319", HOST: "127.0.0.1", NUXT_API_BASE: "http://127.0.0.1:4320/api" }, stdio: "inherit",
  });
  t.after(async () => { api.kill(); web.kill(); await db.$disconnect(); });
  for (let attempt = 0; attempt < 40; attempt++) {
    const ping = await fetch(origin + "/api/auth/me").catch(() => null);
    if (ping?.status === 401) break;
    if (attempt === 39) assert.fail("Test web or API did not start");
    await delay(250);
  }

  const key = randomBytes(7).toString("hex");
  const password = randomBytes(24).toString("base64url");
  const passwordHash = await hash(password, 4);
  const cookies = new Map();
  const ids = new Map();

  async function request(path, role, method = "GET", body, status = 200) {
    const headers = { origin };
    if (cookies.has(role)) headers.cookie = cookies.get(role);
    if (body !== undefined) headers["content-type"] = "application/json";
    const response = await fetch(origin + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual",
    });
    const reason = response.status === status ? "" : (await response.text()).slice(0, 450);
    assert.equal(response.status, status, `${method} ${path} ${reason}`);
    return response;
  }
  const call = async (path, role = "OWNER", method, body, status) =>
    (await request("/api/proxy/" + path, role, method, body, status)).json();

  for (const role of ["OWNER", "PROJECT_MANAGER", "SALES", "WAREHOUSE", "TECHNICIAN", "FINANCE", "CREW"]) {
    const email = `${role.toLowerCase()}-${key}@example.test`;
    ids.set(role, (await db.user.create({ data: { name: role, email, passwordHash, role } })).id);
    const response = await request("/api/auth/login", role, "POST", { email, password });
    const cookie = response.headers.get("set-cookie") ?? "";
    assert.match(cookie, /HttpOnly/i);
    cookies.set(role, cookie.split(";")[0]);
  }

  const period = { startDate: "2030-01-01T09:00:00Z", endDate: "2030-01-01T12:00:00Z" };
  const warehouse = await db.warehouse.create({ data: { name: "QA warehouse", code: key } });
  const customer = await db.customer.create({ data: { name: "QA customer", email: "private@example.test", taxId: "DUMMY" } });
  const project = await db.project.create({ data: { name: "QA project", code: key, customerId: customer.id, budget: 300, ...period } });
  const asset = await db.equipment.create({ data: {
    name: "QA equipment", brand: "QA", model: "QA", category: "test", sku: key, dailyRate: 100, totalQty: 1, availableQty: 1,
  } });
  const unit = await db.equipmentUnit.create({ data: { serialNumber: key, equipmentId: asset.id, warehouseId: warehouse.id } });

  await t.test("all 12 pages render with a real session", async () => {
    const pages = {
      tasks: "งานและการแจ้งเตือน", warehouse: "ปฏิบัติการคลัง", scanner: "สแกน QR และบาร์โค้ด", rfid: "ประตู RFID",
      suppliers: "ซัพพลายเออร์", subrentals: "เช่าช่วง", maintenance: "ซ่อมบำรุง", inspections: "ตรวจสภาพ",
      crew: "ตารางทีมงาน", transport: "รอบขนส่ง", time: "บันทึกเวลาทำงาน", audit: "ประวัติกิจกรรม",
    };
    for (const [path, heading] of Object.entries(pages)) {
      assert.match(await (await request("/" + path, "OWNER")).text(), new RegExp(heading));
    }
  });
  await t.test("customers and operations respect role-specific access", async () => {
    assert.equal((await call("projects/" + project.id)).customer.email, customer.email);
    assert.deepEqual((await call("projects/" + project.id, "CREW")).customer, { id: customer.id, name: customer.name });
    await call("customers", "CREW", "GET", undefined, 403);
    await call("activity", "PROJECT_MANAGER", "GET", undefined, 403);
    await call("inventory/units", "SALES", "GET", undefined, 403);
    await call("suppliers", "FINANCE", "POST", { name: "Restricted" }, 403);
    await call("inspections", "TECHNICIAN");
    await call("team", "CREW");
    const updated = await call("projects/" + project.id, "SALES", "PATCH", { name: "QA updated project" });
    assert.equal(Object.hasOwn(updated, "budget"), false);
    await call("projects/" + project.id, "SALES", "PATCH", { budget: 400 }, 403);
  });
  await t.test("only the task creator and assignee receive task details", async () => {
    const task = await call("tasks", "PROJECT_MANAGER", "POST", { title: "จัดอุปกรณ์", status: "OPEN", assigneeId: ids.get("CREW") }, 201);
    assert.ok((await call("tasks", "CREW")).some(row => row.id === task.id));
    assert.ok(!(await call("tasks", "SALES")).some(row => row.id === task.id));
    const changed = await call("tasks/" + task.id, "CREW", "PATCH", { title: task.title, status: "DONE" });
    assert.equal(changed.status, "DONE");
    assert.equal(changed.assigneeId, ids.get("CREW"));
  });
  await t.test("suppliers, subrentals, QR and RFID persist", async () => {
    const supplier = await call("suppliers", "WAREHOUSE", "POST", { name: "QA supplier", email: "supplier@example.test" }, 201);
    await call("subrentals", "WAREHOUSE", "POST", {
      ...period, supplierId: supplier.id, projectId: project.id, equipmentName: asset.name, qty: 1, rate: "100.25", status: "ACTIVE",
    }, 201);
    assert.ok((await call("subrentals", "SALES")).some(row => row.supplierId === supplier.id));
    await call("suppliers/" + supplier.id, "WAREHOUSE", "DELETE", undefined, 409);
    await call("inventory/units/" + unit.id, "WAREHOUSE", "PATCH", { qrCode: "qr-" + key, rfidTag: "rfid-" + key });
    assert.equal((await call("inventory/units?code=qr-" + key, "TECHNICIAN"))[0].id, unit.id);
    assert.equal((await call("inventory/units?mode=rfid&code=rfid-" + key, "WAREHOUSE"))[0].id, unit.id);
    await call("inventory/units", "WAREHOUSE", "POST", {
      equipmentId: asset.id, warehouseId: warehouse.id, serialNumber: "extra-" + key,
    }, 409);
    await db.equipment.update({ where: { id: asset.id }, data: { totalQty: 2, availableQty: 2 } });
    const registered = await call("inventory/units", "WAREHOUSE", "POST", {
      equipmentId: asset.id, warehouseId: warehouse.id, serialNumber: "extra-" + key,
    }, 201);
    assert.equal(registered.warehouseId, warehouse.id);
  });
  await t.test("maintenance controls stock and inspections record their author", async () => {
    const payload = { equipmentId: asset.id, unitId: unit.id, type: "REPAIR", status: "OPEN", description: "ตรวจสาย" };
    const repair = await call("maintenance", "TECHNICIAN", "POST", payload, 201);
    await call("maintenance/" + repair.id, "TECHNICIAN", "PATCH", { ...payload, status: "IN_PROGRESS" });
    assert.equal((await db.equipmentUnit.findUniqueOrThrow({ where: { id: unit.id } })).status, "MAINTENANCE");
    assert.equal((await db.equipment.findUniqueOrThrow({ where: { id: asset.id } })).availableQty, 1);
    await call("maintenance/" + repair.id, "TECHNICIAN", "PATCH", { ...payload, status: "DONE" });
    assert.equal((await db.equipmentUnit.findUniqueOrThrow({ where: { id: unit.id } })).status, "AVAILABLE");
    assert.equal((await db.equipment.findUniqueOrThrow({ where: { id: asset.id } })).availableQty, 2);
    const checked = await call("inspections", "TECHNICIAN", "POST", {
      equipmentId: asset.id, unitId: unit.id, type: "PERIODIC", result: "PASS",
    }, 201);
    assert.equal(checked.inspectedBy, ids.get("TECHNICIAN"));
  });
  await t.test("crew conflict, transport, time entry and activity history", async () => {
    const assignment = { ...period, userId: ids.get("CREW"), projectId: project.id, role: "CREW" };
    await call("team", "PROJECT_MANAGER", "POST", assignment, 201);
    await call("team", "PROJECT_MANAGER", "POST", assignment, 409);
    const vehicle = await call("transport/vehicles", "WAREHOUSE", "POST", { plate: key, name: "QA Van", type: "VAN" }, 201);
    const trip = await call("transport", "WAREHOUSE", "POST", {
      vehicleId: vehicle.id, projectId: project.id, type: "DELIVERY", scheduledAt: period.startDate,
      from: "คลัง", to: "หน้างาน", status: "SCHEDULED",
    }, 201);
    assert.ok((await call("transport", "CREW")).some(row => row.id === trip.id));
    await call("time/clock-in", "CREW", "POST", { projectId: project.id }, 201);
    await call("time/clock-in", "CREW", "POST", { projectId: project.id }, 409);
    assert.ok(!(await call("time", "SALES")).some(row => row.userId === ids.get("CREW")));
    assert.ok((await call("time/clock-out", "CREW", "POST", {}, 201)).clockOut);
    assert.ok((await call("activity")).some(row => row.entityId === trip.id && row.entity === "transport"));
  });

  await t.test("workspace alerts, global search and public booking request", async () => {
    await call("tasks", "CREW", "POST", { title: "งานใกล้ถึงกำหนด", status: "OPEN", dueAt: new Date(Date.now() + 3600000) }, 201);
    assert.ok((await call("workspace/alerts", "CREW")).some(row => row.title === "งานใกล้ถึงกำหนด"));
    assert.ok((await call("workspace/search?q=QA", "OWNER")).some(row => row.type === "customers"));
    assert.ok(!(await call("workspace/search?q=QA", "CREW")).some(row => row.type === "customers"));
    assert.match(await (await request("/book", undefined)).text(), /ส่งคำขอเช่าอุปกรณ์/);
    const response = await call("booking-requests/submit", "GUEST", "POST", {
      ...period, name: "QA contact", email: "booking@example.test", description: "ขอเช่าอุปกรณ์",
    }, 201);
    assert.deepEqual(response, { received: true });
    await call("booking-requests", "CREW", "GET", undefined, 403);
    const booking = (await call("booking-requests", "SALES")).find(row => row.name === "QA contact");
    assert.ok(booking);
    assert.equal((await call("booking-requests/" + booking.id, "SALES", "PATCH", { status: "CONTACTED" })).status, "CONTACTED");
  });

  await t.test("document PDFs still render through the proxy after renderer hardening", async () => {
    const quote = await call("rentals/quotations", "OWNER", "POST", {
      number: "QT-" + key, title: "ใบเสนอราคา", total: 100, customerId: customer.id, projectId: project.id,
    }, 201);
    const contract = await call("rentals/contracts", "OWNER", "POST", {
      number: "CT-" + key, title: "สัญญาเช่า", total: 100, projectId: project.id, ...period,
    }, 201);
    for (const path of ["quotations/" + quote.id, "contracts/" + contract.id]) {
      const pdf = await request("/api/proxy/rentals/" + path + "/pdf", "OWNER");
      assert.match(pdf.headers.get("content-type") ?? "", /application\/pdf/);
      assert.match(Buffer.from(await pdf.arrayBuffer()).subarray(0, 8).toString(), /^%PDF-/);
    }
  });
});
