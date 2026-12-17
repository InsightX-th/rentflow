import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, test } from "vitest";
import { startHarness, type Harness, type Row } from "./harness";

const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
const period = { startDate: at(24), endDate: at(48) };

interface Booking extends Row { startDate: string; endDate: string }
interface InvoiceRow extends Row { total: string; paid: string; payments: Row[] }
interface Stock { items: { equipment: { id: string }; byStatus: Record<string, number> }[] }

let app: Harness;
let prisma: Harness["db"];
let key: string;
let warehouse: Row;
let customer: Row;
let equipment: Row;
let serial: Row;
let projectA: Booking;
let projectB: Booking;
let projectC: Booking;

const raw = (path: string, method?: string, body?: unknown) => app.request(`/api${path}`, "OWNER", method, body);
const request = <T = Row>(path: string, method?: string, body?: unknown, status = 200) =>
  app.call<T>(path.slice(1), "OWNER", method, body, status);

beforeAll(async () => {
  app = await startHarness();
  prisma = app.db;
  key = app.key;
  warehouse = await prisma.warehouse.create({ data: { code: `WH-${key}`, name: "Workflow warehouse" } });
  customer = await request("/customers", "POST", { name: "Test customer", type: "COMPANY" }, 201);
  const equipmentInput = { sku: key, name: "Test mic", brand: "Brand", model: "Model", category: "microphone", dailyRate: "500.00", totalQty: 2, conditionPercent: 100 };
  await request("/equipment", "POST", { ...equipmentInput, totalQty: -1 }, 400);
  equipment = await request("/equipment", "POST", equipmentInput, 201);
  serial = await prisma.equipmentUnit.create({
    data: { equipmentId: equipment.id, warehouseId: warehouse.id, serialNumber: `SER-${key}` },
  });
  const projectInput = { name: "Event", customerId: customer.id, ...period, status: "CONFIRMED" };
  projectA = await request<Booking>("/projects", "POST", { code: key + "a", ...projectInput }, 201);
  projectB = await request<Booking>("/projects", "POST", { code: key + "b", ...projectInput }, 201);
  projectC = await request<Booking>("/projects", "POST", { code: key + "c", ...projectInput, startDate: period.endDate, endDate: at(72) }, 201);
  await request("/projects/" + projectA.id, "PATCH", { manager: { create: { role: "OWNER" } } }, 400);
});
afterAll(() => app?.stop());

test("concurrent booking, capacity at a boundary, checkout and duplicate return", async () => {
  await request("/rentals", "POST", { projectId: projectA.id, equipmentId: equipment.id, qty: 1, startDate: period.endDate, endDate: period.startDate }, 400);
  const payload = { equipmentId: equipment.id, qty: 2, ...period };
  const responses = await Promise.all([projectA, projectB].map((project) => raw("/rentals", "POST", { ...payload, projectId: project.id })));
  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
  const booking = await responses.find((response) => response.status === 201)!.json() as Row;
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
  assert.equal(((await checkouts.find((response) => response.status === 201)!.json()) as Row).status, "OUT");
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
  const stock = await request<Stock>("/inventory/stock", "GET");
  assert.equal(stock.items.find((row) => row.equipment.id === equipment.id)?.byStatus.AVAILABLE, 2);
  await request(`/rentals/${adjacent.id}/cancel`, "POST", undefined, 201);
});

test("availability uses the peak simultaneous quantity and stock moves persist", async () => {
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

test("quotation and contract are routed and linked to the project", async () => {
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

test("partial payment, concurrency, overpayment and retry", async () => {
  const invoice = await request<InvoiceRow>("/invoices", "POST", {
    number: "INV-" + key, projectId: projectA.id, customerId: customer.id, dueDate: at(120), subtotal: "1000.00", vat: "70.00",
  }, 201);
  const path = `/invoices/${invoice.id}`;
  assert.equal(invoice.total, "1070");
  await request(path, "PATCH", { status: "SENT" });
  const first = await request(path + "/payments", "POST", { amount: "400.01", reference: "first" }, 201);
  const partial = await request<InvoiceRow>(path, "GET");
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
  const final = await request<InvoiceRow>(path, "GET");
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

test("a retry without a bank reference records one payment, two installments record two", async () => {
  const payer = await prisma.customer.create({ data: { name: "Installments" } });
  const invoice = await prisma.invoice.create({ data: {
    number: "INV-RETRY-" + key, customerId: payer.id, status: "SENT",
    dueDate: new Date(at(120)), subtotal: 100.10, vat: 0, total: 100.10,
  } });
  const path = `/invoices/${invoice.id}/payments`;
  const body = { amount: "50.00", requestId: randomUUID() };
  const pay = () => request(path, "POST", body, 201);
  const [first, retry] = await Promise.all([pay(), pay()]);
  assert.equal(first.id, retry.id);
  await request(path, "POST", { ...body, amount: "49.00" }, 409);
  await request(path, "POST", { ...body, requestId: "invalid" }, 400);
  const second = await request(path, "POST", { ...body, requestId: randomUUID() }, 201);
  assert.notEqual(first.id, second.id);
  const summary = await request<{ finance: { outstanding: number } }>(`/customers/${payer.id}/summary`);
  assert.equal(summary.finance.outstanding, 0.10);
  await request(path, "POST", { amount: "0.11", requestId: randomUUID() }, 409);
  await request(path, "POST", { amount: "0.10", requestId: randomUUID() }, 201);
  assert.equal((await pay()).id, first.id);
  const final = await request<InvoiceRow>(`/invoices/${invoice.id}`);
  assert.deepEqual([final.status, final.paid, final.payments.length], ["PAID", final.total, 3]);
});

test("the API prices a quotation itself and prints it", async () => {
  const input = {
    number: "QP-" + key, projectId: projectA.id, customerId: customer.id, title: "Priced", total: "1.00",
    items: [{ description: "Speaker", quantity: 2, unitPrice: 4000, discountPercent: 12.5 }], discount: 700, depositPercent: 5,
  };
  const quotation = await request<Row & { total: string }>("/rentals/quotations", "POST", input, 201);
  assert.equal(quotation.total, "6300");
  const path = `/rentals/quotations/${quotation.id}`;
  assert.equal((await request<{ total: string }>(path, "PATCH", { shippingFee: 100 })).total, "6400");
  assert.equal((await request<{ total: string }>(path, "PATCH", { shippingMethod: "รับเอง" })).total, "6400");
  await request(path, "PATCH", { discount: 99_999 }, 400);
  const pdf = await raw(path + "/pdf");
  assert.equal(pdf.status, 200);
  assert.match(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), /^%PDF-/);
});

test("scanning moves exactly the scanned pieces and keeps the rest", async () => {
  const item = await request("/equipment", "POST", {
    sku: key + "-scan", name: "Scan mic", brand: "B", model: "M", category: "mic", dailyRate: "10", totalQty: 5, conditionPercent: 90,
  }, 201);
  const units: Row[] = [];
  for (const n of [1, 2, 3]) units.push(await prisma.equipmentUnit.create({ data: { equipmentId: item.id, warehouseId: warehouse.id, serialNumber: `SCAN-${n}-${key}` } }));
  const project = await request<Booking>("/projects", "POST", { code: key + "s", name: "Scan", customerId: customer.id, ...period, status: "CONFIRMED" }, 201);
  const booking = await request("/rentals", "POST", { projectId: project.id, equipmentId: item.id, qty: 5, ...period }, 201);
  const available = async () => (await prisma.equipment.findUniqueOrThrow({ where: { id: item.id } })).availableQty;
  const statuses = async () => (await prisma.equipmentUnit.findMany({ where: { equipmentId: item.id }, orderBy: { serialNumber: "asc" } })).map((unit) => unit.status);
  const bookings = async () => (await prisma.reservation.findMany({ where: { projectId: project.id } })).map((row) => `${row.status}:${row.qty}`).sort();
  const stage = async () => (await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).warehouseStage;
  const scan = (direction: string, reservationId: string, qty: number, unitIds: string[], status = 201, warehouseId = warehouse.id) =>
    request("/rentals/scan", "POST", { direction, projectId: project.id, warehouseId, lines: [{ reservationId, qty, unitIds }] }, status);

  const elsewhere = await prisma.warehouse.create({ data: { code: `OTHER-${key}`, name: "Other" } });
  await scan("OUT", booking.id, 1, [units[2].id], 409, elsewhere.id);
  await scan("OUT", booking.id, 1, [serial.id], 409);
  await scan("OUT", booking.id, 6, [units[0].id], 409);
  // Only two pieces have no serial number; a third would really be a unit nobody scanned.
  await scan("OUT", booking.id, 4, [units[2].id], 409);
  assert.deepEqual([await available(), await bookings()], [5, ["RESERVED:5"]]);

  // Unit 3 and one uncounted piece leave; three pieces stay booked.
  await scan("OUT", booking.id, 2, [units[2].id]);
  assert.deepEqual(await statuses(), ["AVAILABLE", "AVAILABLE", "OUT"]);
  assert.deepEqual([await available(), await bookings(), await stage()], [3, ["OUT:2", "RESERVED:3"], "BOOKED"]);
  const rest = await prisma.reservation.findFirstOrThrow({ where: { projectId: project.id, status: "RESERVED" } });
  await scan("OUT", rest.id, 3, [units[0].id, units[1].id]);
  assert.deepEqual([await available(), await bookings(), await stage()], [0, ["OUT:2", "OUT:3"], "OUT"]);

  // A unit that left with the other booking cannot be returned on this one.
  await scan("IN", rest.id, 1, [units[2].id], 409);
  await scan("IN", rest.id, 1, [units[0].id]);
  assert.deepEqual([await available(), await bookings()], [1, ["OUT:2", "OUT:2", "RETURNED:1"]]);
  await scan("IN", rest.id, 1, [units[0].id], 409);
  // Returning the remainder the old way still works.
  await request(`/rentals/${rest.id}/return`, "POST", {}, 201);
  await scan("IN", booking.id, 2, [units[2].id]);
  assert.deepEqual([await available(), await stage()], [5, "RETURNED"]);
  assert.deepEqual(await statuses(), ["AVAILABLE", "AVAILABLE", "AVAILABLE"]);
  const moves = await prisma.stockMove.groupBy({ by: ["type"], where: { projectId: project.id }, _sum: { qty: true } });
  assert.deepEqual(moves.map((row) => [row.type, row._sum.qty]).sort(), [["IN", 5], ["OUT", 5]]);
});
