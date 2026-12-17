import assert from "node:assert/strict";
import { afterAll, beforeAll, test } from "vitest";
import { startHarness, type Harness, type Role, type Row } from "./harness";

const period = { startDate: "2030-01-01T09:00:00Z", endDate: "2030-01-01T12:00:00Z" };

let app: Harness;
let db: Harness["db"];
let key: string;
let ids: Harness["ids"];
let warehouse: Row;
let customer: { id: string; name: string; email: string | null };
let project: Row;
let asset: { id: string; name: string };
let unit: Row;

const call = <T = Row>(path: string, role?: Role, method?: string, body?: unknown, status = 200) =>
  app.call<T>(path, role, method, body, status);
const request = async (path: string, role?: Role, method?: string, body?: unknown) => {
  const response = await app.request(path, role, method, body);
  assert.equal(response.status, 200, path);
  return response;
};

beforeAll(async () => {
  app = await startHarness({ web: true });
  ({ db, key, ids } = app);
  warehouse = await db.warehouse.create({ data: { name: "QA warehouse", code: key } });
  customer = await db.customer.create({ data: { name: "QA customer", email: "private@example.test", taxId: "DUMMY" } });
  project = await db.project.create({ data: { name: "QA project", code: key, customerId: customer.id, budget: 300, ...period } });
  asset = await db.equipment.create({ data: {
    name: "QA equipment", brand: "QA", model: "QA", category: "test", sku: key, dailyRate: 100, totalQty: 1, availableQty: 1,
  } });
  unit = await db.equipmentUnit.create({ data: { serialNumber: key, equipmentId: asset.id, warehouseId: warehouse.id } });
});
afterAll(() => app?.stop());

test("pages render with a real session", async () => {
  const pages = {
    tasks: "งานและการแจ้งเตือน", warehouse: "งานคลังสินค้า", scanner: "สแกน QR / บาร์โค้ด", rfid: "RFID Gate",
    suppliers: "ซัพพลายเออร์", subrentals: "เช่าช่วง", maintenance: "ซ่อมบำรุง", inspections: "ตรวจสภาพ",
    crew: "ตารางทีมงาน", transport: "วางแผนขนส่ง", time: "บันทึกเวลาทำงาน", audit: "ประวัติกิจกรรม",
    quotations: "ใบเสนอราคา", contracts: "สัญญาเช่า", "scanner/labels": "พิมพ์ฉลาก", settings: "ตั้งค่าและสิทธิ์",
  };
  for (const [path, heading] of Object.entries(pages)) {
    assert.match(await (await request("/" + path, "OWNER")).text(), new RegExp(heading));
  }
});
test("customers and operations respect role-specific access", async () => {
  assert.equal((await call<{ customer: { id: string; name: string; email?: string } }>("projects/" + project.id)).customer.email, customer.email);
  assert.deepEqual((await call<{ customer: { id: string; name: string; email?: string } }>("projects/" + project.id, "CREW")).customer, { id: customer.id, name: customer.name });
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
test("only the task creator and assignee receive task details", async () => {
  const task = await call("tasks", "PROJECT_MANAGER", "POST", { title: "จัดอุปกรณ์", status: "OPEN", assigneeId: ids.get("CREW") }, 201);
  assert.ok((await call<Row[]>("tasks", "CREW")).some(row => row.id === task.id));
  assert.ok(!(await call<Row[]>("tasks", "SALES")).some(row => row.id === task.id));
  const changed = await call("tasks/" + task.id, "CREW", "PATCH", { title: task.title, status: "DONE" });
  assert.equal(changed.status, "DONE");
  assert.equal(changed.assigneeId, ids.get("CREW"));
});
test("suppliers, subrentals, QR and RFID persist", async () => {
  const supplier = await call("suppliers", "WAREHOUSE", "POST", { name: "QA supplier", email: "supplier@example.test" }, 201);
  await call("subrentals", "WAREHOUSE", "POST", {
    ...period, supplierId: supplier.id, projectId: project.id, equipmentName: asset.name, qty: 1, rate: "100.25", status: "ACTIVE",
  }, 201);
  assert.ok((await call<Row[]>("subrentals", "SALES")).some(row => row.supplierId === supplier.id));
  await call("suppliers/" + supplier.id, "WAREHOUSE", "DELETE", undefined, 409);
  await call("inventory/units/" + unit.id, "WAREHOUSE", "PATCH", { qrCode: "qr-" + key, rfidTag: "rfid-" + key });
  assert.equal((await call<Row[]>("inventory/units?code=qr-" + key, "TECHNICIAN"))[0].id, unit.id);
  assert.equal((await call<Row[]>("inventory/units?mode=rfid&code=rfid-" + key, "WAREHOUSE"))[0].id, unit.id);
  await call("inventory/units", "WAREHOUSE", "POST", {
    equipmentId: asset.id, warehouseId: warehouse.id, serialNumber: "extra-" + key,
  }, 409);
  await db.equipment.update({ where: { id: asset.id }, data: { totalQty: 2, availableQty: 2 } });
  const registered = await call("inventory/units", "WAREHOUSE", "POST", {
    equipmentId: asset.id, warehouseId: warehouse.id, serialNumber: "extra-" + key, conditionPercent: 90,
  }, 201);
  assert.equal(registered.warehouseId, warehouse.id);
  assert.equal(registered.conditionPercent, 90);
});
test("unit condition is a whole percentage that can be updated or cleared", async () => {
  await call("inventory/units/" + unit.id, "WAREHOUSE", "PATCH", { conditionPercent: 101 }, 400);
  await call("inventory/units/" + unit.id, "WAREHOUSE", "PATCH", { conditionPercent: 75.5 }, 400);
  await call("inventory/units/" + unit.id, "TECHNICIAN", "PATCH", { conditionPercent: 80 }, 403);
  assert.equal((await call("inventory/units/" + unit.id, "WAREHOUSE", "PATCH", { conditionPercent: 75 })).conditionPercent, 75);
  assert.equal((await call<Row[]>("inventory/units?code=qr-" + key, "TECHNICIAN"))[0].conditionPercent, 75);
  assert.equal((await call("inventory/units/" + unit.id, "WAREHOUSE", "PATCH", { conditionPercent: null })).conditionPercent, null);
});
test("maintenance controls stock and inspections record their author", async () => {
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
test("crew conflict, transport, time entry and activity history", async () => {
  const assignment = { ...period, userId: ids.get("CREW"), projectId: project.id, role: "CREW" };
  await call("team", "PROJECT_MANAGER", "POST", assignment, 201);
  await call("team", "PROJECT_MANAGER", "POST", assignment, 409);
  const vehicle = await call("transport/vehicles", "WAREHOUSE", "POST", { plate: key, name: "QA Van", type: "VAN" }, 201);
  const trip = await call("transport", "WAREHOUSE", "POST", {
    vehicleId: vehicle.id, projectId: project.id, type: "DELIVERY", scheduledAt: period.startDate,
    from: "คลัง", to: "หน้างาน", status: "SCHEDULED",
  }, 201);
  assert.ok((await call<Row[]>("transport", "CREW")).some(row => row.id === trip.id));
  await call("time/clock-in", "CREW", "POST", { projectId: project.id }, 201);
  await call("time/clock-in", "CREW", "POST", { projectId: project.id }, 409);
  assert.ok(!(await call<Row[]>("time", "SALES")).some(row => row.userId === ids.get("CREW")));
  assert.ok((await call("time/clock-out", "CREW", "POST", {}, 201)).clockOut);
  assert.ok((await call<Row[]>("activity")).some(row => row.entityId === trip.id && row.entity === "transport"));
});

test("workspace alerts, global search, and no public booking endpoint", async () => {
  await call("tasks", "CREW", "POST", { title: "งานใกล้ถึงกำหนด", status: "OPEN", dueAt: new Date(Date.now() + 3600000) }, 201);
  assert.ok((await call<Row[]>("workspace/alerts", "CREW")).some(row => row.detail === "งานใกล้ถึงกำหนด" && row.title === "งานใกล้ครบกำหนด"));
  assert.ok((await call<Row[]>("workspace/search?q=QA", "OWNER")).some(row => row.type === "customers"));
  assert.ok(!(await call<Row[]>("workspace/search?q=QA", "CREW")).some(row => row.type === "customers"));
  assert.equal((await app.request("/api/proxy/booking-requests/submit", undefined, "POST", {})).status, 404);
});

test("document PDFs still render through the proxy after renderer hardening", async () => {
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
