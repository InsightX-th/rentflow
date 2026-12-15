// Run from apps/api against a disposable local PostgreSQL database named rentflow_workflow_test.
require("reflect-metadata");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { test } = require("node:test");
const { Module, ValidationPipe } = require("@nestjs/common");
const { APP_GUARD, NestFactory } = require("@nestjs/core");
const { hash } = require("bcryptjs");
const { AuthModule } = require("../auth/auth.module");
const { SessionGuard } = require("../auth/session.guard");
const { CustomersModule } = require("../customers/customers.module");
const { EquipmentModule } = require("../equipment/equipment.module");
const { InventoryModule } = require("../inventory/inventory.module");
const { InvoicesModule } = require("../invoices/invoices.module");
const { PrismaModule } = require("../prisma/prisma.module");
const { PrismaService } = require("../prisma/prisma.service");
const { ProjectsModule } = require("../projects/projects.module");
const { RentalsModule } = require("./rentals.module");

class WorkflowTestModule {}
Module({
  imports: [PrismaModule, AuthModule, CustomersModule, EquipmentModule, InventoryModule, InvoicesModule, ProjectsModule, RentalsModule],
  providers: [{ provide: APP_GUARD, useClass: SessionGuard }],
})(WorkflowTestModule);

test("rental workflow against PostgreSQL through the HTTP API", async (t) => {
  const database = new URL(process.env.DATABASE_URL ?? "");
  assert.match(database.hostname, /^(localhost|127\.0\.0\.1)$/);
  assert.equal(database.pathname, "/rentflow_workflow_test");

  const app = await NestFactory.create(WorkflowTestModule, { logger: false });
  const prisma = app.get(PrismaService);
  t.after(async () => {
    await app.close();
    await prisma.$disconnect();
  });
  app.setGlobalPrefix("api");
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  await app.listen(0, "127.0.0.1");
  const base = (await app.getUrl()) + "/api";
  const key = randomBytes(8).toString("hex");
  const email = `workflow-${key}@example.test`;
  const password = randomBytes(24).toString("base64url");
  await prisma.user.create({ data: { name: "Workflow test", email, passwordHash: await hash(password, 4), role: "OWNER" } });
  let cookie;
  async function raw(path, method = "GET", body) {
    return fetch(base + path, {
      method,
      headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }
  async function request(path, method, body, status = 200) {
    const response = await raw(path, method, body);
    const result = await response.json();
    assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(result)}`);
    return result;
  }
  const login = await raw("/auth/login", "POST", { email, password });
  assert.equal(login.status, 200);
  cookie = login.headers.get("set-cookie").split(";")[0];

  const warehouse = await prisma.warehouse.create({ data: { code: `WH-${key}`, name: "Workflow warehouse" } });
  const customer = await request("/customers", "POST", { name: "Test customer", type: "COMPANY" }, 201);
  const equipmentInput = { sku: key, name: "Test mic", brand: "Brand", model: "Model", category: "microphone", dailyRate: "500.00", totalQty: 2 };
  await request("/equipment", "POST", { ...equipmentInput, totalQty: -1 }, 400);
  const equipment = await request("/equipment", "POST", equipmentInput, 201);
  const serial = await prisma.equipmentUnit.create({
    data: { equipmentId: equipment.id, warehouseId: warehouse.id, serialNumber: `SER-${key}` },
  });
  const at = (hours) => new Date(Date.now() + hours * 3_600_000).toISOString();
  const period = { startDate: at(24), endDate: at(48) };
  const projectInput = { name: "Event", customerId: customer.id, ...period, status: "CONFIRMED" };
  const projectA = await request("/projects", "POST", { code: key + "a", ...projectInput }, 201);
  const projectB = await request("/projects", "POST", { code: key + "b", ...projectInput }, 201);
  const projectC = await request("/projects", "POST", { code: key + "c", ...projectInput, startDate: period.endDate, endDate: at(72) }, 201);
  await request("/projects/" + projectA.id, "PATCH", { manager: { create: { role: "OWNER" } } }, 400);

  await t.test("concurrent booking, capacity at a boundary, checkout and duplicate return", async () => {
    await request("/rentals", "POST", { projectId: projectA.id, equipmentId: equipment.id, qty: 1, startDate: period.endDate, endDate: period.startDate }, 400);
    const payload = { equipmentId: equipment.id, qty: 2, ...period };
    const responses = await Promise.all([projectA, projectB].map((project) => raw("/rentals", "POST", { ...payload, projectId: project.id })));
    assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
    const booking = await responses.find((response) => response.status === 201).json();
    assert.equal(await prisma.reservation.count({ where: { equipmentId: equipment.id } }), 1);
    const capacity = await request("/rentals/availability?" + new URLSearchParams({ equipmentId: equipment.id, ...period }), "GET");
    assert.equal(capacity.availableQty, 0);
    const adjacent = await request("/rentals", "POST", {
      ...payload, projectId: projectC.id, startDate: projectC.startDate, endDate: projectC.endDate,
    }, 201);
    await request(`/equipment/${equipment.id}`, "PATCH", { totalQty: 1 }, 409);
    await request(`/inventory/moves`, "POST", { type: "OUT", equipmentId: equipment.id, warehouseId: warehouse.id, qty: 1 }, 409);
    const checkouts = await Promise.all([1, 2].map(() => raw(`/rentals/${booking.id}/checkout`, "POST", { warehouseId: warehouse.id })));
    assert.deepEqual(checkouts.map((response) => response.status).sort(), [201, 409]);
    assert.equal((await checkouts.find((response) => response.status === 201).json()).status, "OUT");
    assert.equal((await prisma.equipment.findUniqueOrThrow({ where: { id: equipment.id } })).availableQty, 0);
    assert.equal((await prisma.equipmentUnit.findUniqueOrThrow({ where: { id: serial.id } })).status, "OUT");
    const returned = await Promise.all([1, 2].map(() => raw(`/rentals/${booking.id}/return`, "POST", {})));
    assert.deepEqual(returned.map((response) => response.status).sort(), [201, 409]);
    const finalStock = await prisma.equipment.findUniqueOrThrow({ where: { id: equipment.id } });
    assert.equal(finalStock.totalQty, 2);
    assert.equal(finalStock.availableQty, 2);
    const item = await prisma.equipmentUnit.findUniqueOrThrow({ where: { id: serial.id } });
    assert.equal(item.status, "AVAILABLE");
    const moves = await prisma.stockMove.findMany({ where: { reference: `reservation:${booking.id}` } });
    assert.deepEqual(moves.map(({ type }) => type).sort(), ["IN", "OUT"]);
    const stock = await request("/inventory/stock", "GET");
    assert.equal(stock.items.find((row) => row.equipment.id === equipment.id).byStatus.AVAILABLE, 2);
    await request(`/rentals/${adjacent.id}/cancel`, "POST", undefined, 201);
  });

  await t.test("availability uses the peak simultaneous quantity and stock moves persist", async () => {
    const path = "/rentals";
    const midpoint = new Date((Date.parse(period.startDate) + Date.parse(period.endDate)) / 2).toISOString();
    const first = await request(path, "POST", { projectId: projectA.id, equipmentId: equipment.id, qty: 1, startDate: period.startDate, endDate: midpoint }, 201);
    const second = await request(path, "POST", { projectId: projectA.id, equipmentId: equipment.id, qty: 1, startDate: midpoint, endDate: period.endDate }, 201);
    const spanning = await request(path, "POST", { projectId: projectB.id, equipmentId: equipment.id, qty: 1, ...period }, 201);
    const movement = { equipmentId: equipment.id, warehouseId: warehouse.id, qty: 1 };
    await request("/inventory/moves", "POST", { ...movement, type: "IN" }, 201);
    assert.equal((await prisma.equipment.findUniqueOrThrow({ where: { id: equipment.id } })).totalQty, 3);
    await request("/inventory/moves", "POST", { ...movement, type: "OUT" }, 201);
    assert.equal((await prisma.equipment.findUniqueOrThrow({ where: { id: equipment.id } })).totalQty, 2);
    const destination = await prisma.warehouse.create({ data: { code: `DEST-${key}`, name: "Destination" } });
    await request("/inventory/moves", "POST", { ...movement, warehouseId: destination.id, type: "TRANSFER", unitId: serial.id }, 201);
    assert.equal((await prisma.equipmentUnit.findUniqueOrThrow({ where: { id: serial.id } })).warehouseId, destination.id);
    for (const { id } of [first, second, spanning]) await request(`/rentals/${id}/cancel`, "POST", undefined, 201);
  });

  await t.test("quotation and contract are routed and linked to the project", async () => {
    const quotation = await request("/rentals/quotations", "POST", {
      number: "QT-" + key, projectId: projectA.id, customerId: customer.id, title: "Quote", total: "1000.00",
    }, 201);
    await request(`/rentals/quotations/${quotation.id}`, "PATCH", { status: "SENT" });
    const contract = await request("/rentals/contracts", "POST", {
      number: "CT-" + key, projectId: projectA.id, title: "Rental agreement", ...period, total: "1000",
    }, 201);
    await request(`/rentals/contracts/${contract.id}`, "PATCH", { status: "ACTIVE" });
    assert.equal((await request("/rentals/contracts?projectId=" + projectA.id, "GET")).total, 1);
  });

  await t.test("partial payment, concurrency, overpayment and retry", async () => {
    const invoice = await request("/invoices", "POST", {
      number: "INV-" + key, projectId: projectA.id, customerId: customer.id, dueDate: at(120), subtotal: "1000.00", vat: "70.00",
    }, 201);
    const path = `/invoices/${invoice.id}`;
    assert.equal(invoice.total, "1070");
    await request(path, "PATCH", { status: "SENT" });
    const first = await request(path + "/payments", "POST", { amount: "400.01", reference: "first" }, 201);
    const partial = await request(path, "GET");
    assert.equal(partial.status, "PARTIAL");
    assert.equal(partial.paid, "400.01");
    await request(path + "/payments", "POST", { amount: "670.00", reference: "excess" }, 409);
    await request(path + "/payments", "POST", { amount: "1.001" }, 400);
    const settle = { amount: "669.99", reference: "settlement" };
    const concurrent = await Promise.all([
      raw(path + "/payments", "POST", settle),
      raw(path + "/payments", "POST", { ...settle, reference: "another-reference" }),
    ]);
    assert.deepEqual(concurrent.map((response) => response.status).sort(), [201, 409]);
    const samePayment = await request(path + "/payments", "POST", { amount: "400.01", reference: "first" }, 201);
    assert.equal(samePayment.id, first.id);
    const final = await request(path, "GET");
    assert.equal(final.status, "PAID");
    assert.equal(final.paid, final.total);
    assert.equal(final.payments.length, 2);
    const inconsistent = await prisma.invoice.create({
      data: {
        number: "INV-LEGACY-" + key, customerId: customer.id, status: "PARTIAL",
        dueDate: new Date(at(120)), subtotal: 100, vat: 0, total: 100, paid: 20,
      },
    });
    await request(`/invoices/${inconsistent.id}/payments`, "POST", { amount: "10" }, 409);
    assert.equal(await prisma.payment.count({ where: { invoiceId: inconsistent.id } }), 0);
  });
});
