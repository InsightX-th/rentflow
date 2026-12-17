import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, test } from "vitest";
import { day } from "./browser";
import { startHarness, type Harness, type Row } from "./harness";

let app: Harness;
let key: string;
let customer: Row;
let equipment: Row;
let warehouse: Row;
let project: Row;
const status = async () => (await app.db.project.findUniqueOrThrow({ where: { id: project.id } })).status;

beforeAll(async () => {
  app = await startHarness();
  key = app.key.slice(0, 6);
  await app.db.companyProfile.deleteMany();
  customer = await app.call("customers", "SALES", "POST", { name: `ลูกค้า ${key}`, creditDays: 30, creditLimit: 10000, discountPercent: 10 });
  warehouse = await app.call("inventory/warehouses", "OWNER", "POST", { name: "คลังทดสอบ", code: `T${key}`, location: "1 ถนนทดสอบ", province: "กรุงเทพฯ", manager: "สมพงษ์", phone: "02", isActive: true });
  equipment = await app.call("equipment", "OWNER", "POST", { sku: `L-${key}`, name: `ลำโพง ${key}`, brand: "B", model: "M", category: "line-array", dailyRate: 1000, totalQty: 4, conditionPercent: 100 });
  project = await app.call("projects", "SALES", "POST", { code: `L-${key}`, name: `งาน ${key}`, customerId: customer.id, startDate: day(1), endDate: day(4), status: "INQUIRY" });
});
afterAll(() => app?.stop());

test("a job walks through its stages, and documents carry its prices", async () => {
  const booking = await app.call("rentals", "SALES", "POST", { projectId: project.id, equipmentId: equipment.id, qty: 2, startDate: day(1), endDate: day(4) });
  const pricing = await app.call<{ lines: Record<string, number>[]; total: number; regular: number }>(`projects/${project.id}/pricing`, "SALES");
  // 3 days cost 2 times the daily price; this customer gets 10% off.
  assert.deepEqual([pricing.lines[0].days, pricing.lines[0].multiplier, pricing.regular, pricing.total], [3, 2, 4000, 3600]);

  const quotation = await app.call<Row & { number: string; total: string }>(`rentals/quotations/from-project/${project.id}`, "SALES", "POST");
  assert.match(quotation.number, /^QT-\d{4}-\d{4,}$/);
  assert.equal(Number(quotation.total), 3600);
  await app.call(`invoices/project/${project.id}`, "FINANCE", "POST", { kind: "FINAL" }, 409);
  await app.call(`rentals/quotations/${quotation.id}`, "SALES", "PATCH", { status: "SENT" });
  assert.equal(await status(), "QUOTED");
  await app.call(`rentals/quotations/${quotation.id}`, "SALES", "PATCH", { status: "ACCEPTED" });
  assert.equal(await status(), "CONFIRMED");

  const deposit = await app.call<Row & { total: string; vat: string; dueDate: string }>(`invoices/project/${project.id}`, "FINANCE", "POST", { kind: "DEPOSIT", percent: 50 });
  assert.deepEqual([Number(deposit.total), Number(deposit.vat)], [1800, 117.76]);
  assert.equal(Math.round((Date.parse(deposit.dueDate) - Date.now()) / 86_400_000), 30);
  await app.call(`invoices/${deposit.id}`, "FINANCE", "PATCH", { status: "SENT" });
  assert.equal(await status(), "CONFIRMED", "a deposit does not end the job");
  await app.call(`invoices/${deposit.id}/payments`, "FINANCE", "POST", { amount: 1800 });

  await app.call(`inventory/board/${project.id}`, "WAREHOUSE", "PATCH", { stage: "PICKING" });
  assert.equal(await status(), "PREPARING");
  await app.call(`rentals/${booking.id}/checkout`, "WAREHOUSE", "POST", { warehouseId: warehouse.id });
  assert.equal(await status(), "DISPATCHED");
  await app.call(`projects/${project.id}`, "SALES", "PATCH", { status: "ON_SITE" });
  await app.call(`rentals/${booking.id}/return`, "WAREHOUSE", "POST", {});
  assert.equal(await status(), "RETURNED");

  const final = await app.call<Row & { total: string }>(`invoices/project/${project.id}`, "FINANCE", "POST", { kind: "FINAL" });
  assert.equal(Number(final.total), 1800);
  await app.call(`invoices/project/${project.id}`, "FINANCE", "POST", { kind: "FINAL" }, 409);
  await app.call(`invoices/${final.id}`, "FINANCE", "PATCH", { status: "SENT" });
  assert.equal(await status(), "INVOICED");
});

test("schedule: steps are saved in order only", async () => {
  await app.call(`projects/${project.id}/milestones`, "SALES", "PUT", { startAt: `${day(2)}T09:00:00Z`, endAt: `${day(1)}T09:00:00Z` }, 400);
  await app.call(`projects/${project.id}/milestones`, "CREW", "PUT", {}, 403);
  await app.call(`projects/${project.id}/milestones`, "SALES", "PUT", { prepareAt: `${day(0)}T02:00:00Z`, startAt: `${day(1)}T02:00:00Z`, endAt: null });
  const saved = await app.db.project.findUniqueOrThrow({ where: { id: project.id } });
  assert.deepEqual(saved.milestones, { prepareAt: `${day(0)}T02:00:00.000Z`, startAt: `${day(1)}T02:00:00.000Z` });
});

test("costs from every source reach the project result, and pay stays private", async () => {
  const userId = app.ids.get("CREW");
  const shift = { projectId: project.id, userId, role: "CREW", startDate: `${day(1)}T02:00:00Z`, endDate: `${day(2)}T01:00:00Z`, dailyRate: 500 };
  const crew = await app.call("team", "PROJECT_MANAGER", "POST", { ...shift, status: "PENDING" });
  await app.call("team", "PROJECT_MANAGER", "POST", shift, 409);
  await app.call(`team/${crew.id}`, "PROJECT_MANAGER", "PATCH", { ...shift, status: "DECLINED" });
  // Someone who said no is free for another job, and is not paid.
  await app.call("team", "PROJECT_MANAGER", "POST", { ...shift, status: "ACCEPTED" });
  const vehicle = await app.call("transport/vehicles", "WAREHOUSE", "POST", { plate: key, name: "รถ", type: "VAN" });
  await app.call("transport", "WAREHOUSE", "POST", { vehicleId: vehicle.id, projectId: project.id, type: "DELIVERY", scheduledAt: `${day(1)}T01:00:00Z`, from: "คลัง", to: "งาน", status: "SCHEDULED", cost: 300, distanceKm: 20 });
  await app.call("subrentals", "WAREHOUSE", "POST", { projectId: project.id, equipmentName: "ไมค์", qty: 2, rate: 100, startDate: day(1), endDate: day(2), status: "ACTIVE" });
  await app.call("invoices/expenses", "SALES", "POST", { projectId: project.id, category: "FOOD", description: "ข้าว", amount: 64.49 }, 403);
  const expense = await app.call("invoices/expenses", "FINANCE", "POST", { projectId: project.id, category: "FOOD", description: "ข้าว", amount: 64.49 });

  const finance = await app.call<{ invoiced: number; paid: number; outstanding: number; profit: number; costs: Record<string, number> }>(`invoices/project/${project.id}`, "FINANCE");
  assert.deepEqual(finance.costs, { labour: 500, transport: 300, subrental: 200, other: 64.49, total: 1064.49 });
  assert.deepEqual([finance.invoiced, finance.paid, finance.outstanding], [3600, 1800, 1800]);
  assert.equal(Math.round(finance.profit * 100) / 100, 2300); // 3600 / 1.07 − 1064.49
  await app.call(`invoices/project/${project.id}`, "SALES", "GET", undefined, 403);

  const rows = (role: "CREW" | "PROJECT_MANAGER") => app.call<Row[]>(`team?projectId=${project.id}`, role);
  assert.equal((await rows("CREW")).some((row) => "dailyRate" in row), false);
  assert.equal((await rows("PROJECT_MANAGER")).every((row) => "dailyRate" in row), true);
  const detail = await app.call<{ assignments: Row[]; trips: Row[] }>(`projects/${project.id}`, "CREW");
  assert.equal(JSON.stringify(detail).includes("dailyRate\":\"500"), false);
  assert.equal(detail.trips.length, 1);

  const activity = await app.call<{ entity: string }[]>(`projects/${project.id}/activity`, "OWNER");
  assert.ok(["projects", "rentals", "invoices", "team", "transport"].every((entity) => activity.some((row) => row.entity === entity)));
  await app.call(`invoices/expenses/${expense.id}`, "FINANCE", "DELETE");
});

test("customer page: credit used follows what is owed", async () => {
  const path = `customers/${customer.id}/summary`;
  const finance = await app.call<{ finance: Record<string, number>; projects: Row[]; quotations: Row[] }>(path, "FINANCE");
  assert.deepEqual(finance.finance, { invoiced: 3600, outstanding: 1800, paid: 1800, overdue: 0, creditUsed: 18 });
  assert.equal(finance.projects.length, 1);
  const sales = await app.call<{ finance: unknown; invoices: unknown }>(path, "SALES");
  assert.deepEqual([sales.finance, sales.invoices], [null, null]);
});

test("warehouses and price rules", async () => {
  const body = { name: "คลังทดสอบ", code: `T${key}`, isActive: false };
  await app.call("inventory/warehouses", "OWNER", "POST", { ...body, code: "ไทย" }, 400);
  await app.db.equipmentUnit.create({ data: { equipmentId: equipment.id, warehouseId: warehouse.id, serialNumber: `S-${key}` } });
  await app.call(`inventory/warehouses/${warehouse.id}`, "OWNER", "PATCH", body, 409);
  await app.call("company/rules", "FINANCE", "PUT", { dayRates: [1], extraDayRate: 1, overtimeHours: 8 }, 403);
  await app.call("company/rules", "OWNER", "PUT", { dayRates: [], extraDayRate: 1, overtimeHours: 8 }, 400);
  await app.call("company/rules", "OWNER", "PUT", { dayRates: [1, 2], extraDayRate: 1, overtimeHours: 8 });
  assert.equal((await app.call<{ lines: { multiplier: number }[] }>(`projects/${project.id}/pricing`)).lines[0].multiplier, 3);
  await app.db.companyProfile.deleteMany();
});

test("alerts: each problem shows up for those who may see it, and goes away when solved", async () => {
  const past = (days: number) => new Date(Date.now() - days * 86_400_000);
  const alerts = async (role: "OWNER" | "SALES" | "CREW") => (await app.call<{ id: string; title: string; detail: string }[]>("workspace/alerts", role)).map(({ id }) => id);
  const [late, invoice, checked] = await Promise.all([
    app.db.reservation.create({ data: { projectId: project.id, equipmentId: equipment.id, qty: 1, startDate: past(3), endDate: past(1), status: "OUT" } }),
    app.db.invoice.create({ data: { number: `LATE-${key}`, customerId: customer.id, status: "SENT", issueDate: past(20), dueDate: past(5), subtotal: 100, vat: 7, total: 107, paid: 0 } }),
    app.db.inspection.create({ data: { equipmentId: equipment.id, type: "IN", result: "FAIL", notes: "ขั้วหัก" } }),
  ]);
  const short = await app.db.reservation.create({ data: { projectId: project.id, equipmentId: equipment.id, qty: 9, startDate: new Date(`${day(2)}T02:00:00Z`), endDate: new Date(`${day(3)}T02:00:00Z`) } });
  const shift = (hours: number) => ({ userId: app.ids.get("SALES")!, projectId: project.id, startDate: new Date(Date.parse(`${day(5)}T00:00:00Z`) + hours * 3_600_000), endDate: new Date(`${day(6)}T00:00:00Z`) });
  const first = await app.db.assignment.create({ data: shift(0) });
  const second = await app.db.assignment.create({ data: shift(5) });

  const all = await alerts("OWNER");
  const expected = [`late:${project.id}`, `invoice:${invoice.id}`, `inspection:${checked.id}`, `crew:${second.id}:${first.id}`];
  assert.deepEqual(expected.filter((id) => !all.includes(id)), []);
  // 4 in stock; 9 booked, plus the late piece that has not come back.
  assert.ok(all.includes(`short:${equipment.id}:6`), all.join());
  const sales = await alerts("SALES");
  assert.deepEqual([sales.includes(`late:${project.id}`), sales.includes(`invoice:${invoice.id}`), sales.includes(`inspection:${checked.id}`)], [true, false, false]);
  const overview = await app.call<{ crewConflicts: number }>("dashboard/overview");
  assert.ok(overview.crewConflicts >= 1);

  await app.db.assignment.deleteMany({ where: { id: { in: [first.id, second.id] } } });
  await app.db.reservation.deleteMany({ where: { id: { in: [late.id, short.id] } } });
  await app.db.invoice.delete({ where: { id: invoice.id } });
  const after = await alerts("OWNER");
  assert.deepEqual(expected.filter((id) => after.includes(id)), [`inspection:${checked.id}`]);
  await app.db.inspection.delete({ where: { id: checked.id } });
});

test("all twelve reports answer, with matching columns and rows", async () => {
  const names = ["revenue", "customers", "categories", "utilization", "popular", "roi", "profit", "receivables", "maintenance", "subrentals", "labour", "stock"];
  for (const name of names) {
    const report = await app.call<{ kpis: unknown[]; columns: { key: string }[]; rows: Record<string, unknown>[]; chart: { series: string[]; points: { values: number[] }[] } }>(
      `reports/${name}?from=${day(-30)}&to=${day(10)}`, "FINANCE");
    assert.equal(report.kpis.length, 4, name);
    for (const row of report.rows) assert.ok(report.columns.every(({ key }) => row[key] !== undefined), name);
    assert.ok(report.chart.points.every(({ values }) => values.length === report.chart.series.length && values.every(Number.isFinite)), name);
  }
  const profit = await app.call<{ rows: Record<string, unknown>[] }>(`reports/profit?from=${day(-30)}&to=${day(10)}`, "FINANCE");
  assert.deepEqual(profit.rows.find((row) => row.code === `L-${key}`), {
    project: `งาน ${key}`, code: `L-${key}`, revenue: 3364.48, labour: 500, transport: 300, subrental: 200, other: 0, profit: 2364.48, margin: 70.3,
  });
  await app.call(`reports/revenue?from=${day(-30)}&to=${day(10)}`, "SALES", "GET", undefined, 403);
  await app.call("reports/revenue", "OWNER", "GET", undefined, 400);
  await app.call(`reports/constructor?from=${day(0)}&to=${day(1)}`, "OWNER", "GET", undefined, 404);
});

test("assistant: uses a local server, looks things up within the person's permissions", async () => {
  interface Sent { model: string; max_tokens?: number; reasoning_effort?: string; tools?: { function: { name: string } }[]; messages: { role: string; content: string }[] }
  const sent: Sent[] = [];
  const auth: (string | undefined)[] = [];
  const team: unknown[] = [];
  let supportsTools = true;
  const server: Server = createServer((request, response) => {
    const reply = (body: unknown, code = 200) => { response.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(body)); };
    auth.push(request.headers.authorization);
    team.push(request.headers["x-team"]);
    if (request.url === "/v1/models") return reply({ data: [{ id: "test-model" }] });
    let text = "";
    request.on("data", (chunk) => { text += String(chunk); }).on("end", () => {
      const body = JSON.parse(text) as Sent;
      sent.push(body);
      if (body.tools && !supportsTools) return reply({ error: "does not support tools" }, 400);
      const last = body.messages.at(-1);
      if (body.tools && last?.role === "user") {
        const call = (name: string, input: object) => ({ id: name, type: "function", function: { name, arguments: JSON.stringify(input) } });
        return reply({ choices: [{ message: { content: "", tool_calls: [
          call("unpaid_invoices", {}), call("check_availability", { search: `L-${key}`, from: day(1), to: day(2) }),
          call("use_skill", { name: "ตอบลูกค้า" }),
        ] } }] });
      }
      reply({ choices: [{ message: { content: "<think>hidden</think>คำตอบ" } }] });
    });
  });
  await new Promise<void>((done) => server.listen(0, done));
  const aiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const ask = (role: "OWNER" | "CREW", status = 201) => app.call<{ reply: string }>("assistant/chat", role, "POST", { messages: [{ role: "user", content: "ว่างไหม" }] }, status);
  const connection = { baseUrl: aiUrl, apiKey: "", headers: [] as { name: string; value: string }[] };
  const model = { id: "test-model", name: "", contextWindow: 200000, maxOutput: 500, effort: "low" };
  try {
    await ask("OWNER", 409);
    await app.call("ai-provider", "SALES", "PUT", { ...connection, name: "x", models: [model] }, 403);
    await app.call("ai-provider/models", "OWNER", "POST", { ...connection, baseUrl: "file:///etc/passwd" }, 400);
    assert.deepEqual(await app.call("ai-provider/models", "OWNER", "POST", connection), { models: ["test-model"] });
    const saved = await app.call("ai-provider", "OWNER", "PUT", { ...connection, name: "Local", apiKey: "secret-key", headers: [{ name: "X-Team", value: "secret-header" }], models: [model] });
    assert.equal(JSON.stringify([saved, await app.call("ai-provider"), await app.call("assistant")]).includes("secret-"), false);
    const stored = await app.db.aiProvider.findFirstOrThrow();
    assert.match(stored.apiKey, /^rf:v1:/);
    assert.ok(!JSON.stringify(stored.headers).includes("secret-header"));
    // Left empty, the key is kept for this server, and never sent to another one.
    const again = { ...connection, headers: [{ name: "X-Team", value: "" }] };
    await app.call("ai-provider", "OWNER", "PUT", { ...again, name: "Local", models: [model] });
    await app.call("ai-provider/models", "OWNER", "POST", again);
    assert.deepEqual([auth.at(-1), team.at(-1)], ["Bearer secret-key", "secret-header"]);
    await app.call("ai-provider/models", "OWNER", "POST", { ...again, baseUrl: aiUrl.replace("127.0.0.1", "localhost") });
    assert.deepEqual([auth.at(-1), team.at(-1)], [undefined, ""]);
    await app.call("assistant/chat", "OWNER", "POST", { model: "other", messages: [{ role: "user", content: "x" }] }, 409);

    assert.equal((await ask("OWNER")).reply, "คำตอบ");
    const tools = sent[1].messages.filter((message) => message.role === "tool").map((message) => message.content);
    assert.match(tools[0], new RegExp(`ลูกค้า ${key}`));
    assert.equal((JSON.parse(tools[1]) as { free: number }[])[0].free, 4);

    assert.deepEqual([sent[0].max_tokens, sent[0].reasoning_effort, auth.at(-1)], [500, "low", "Bearer secret-key"]);

    sent.length = 0;
    await ask("CREW");
    assert.equal(sent[0].tools?.some((tool) => tool.function.name === "unpaid_invoices"), false);
    assert.equal(sent[0].messages[0].content.includes("unpaidInvoices"), false);
    assert.match(sent[1].messages.find((message) => message.role === "tool")?.content ?? "", /Not available/);

    const skill = { name: "ตอบลูกค้า", description: "เมื่อต้องร่างข้อความถึงลูกค้า", content: "ลงท้ายด้วยเบอร์โทรบริษัท", isActive: true };
    await app.call("ai-provider/skills", "SALES", "POST", skill, 403);
    const added = await app.call("ai-provider/skills", "OWNER", "POST", skill);
    await app.call("ai-provider/skills", "OWNER", "POST", skill, 409);
    assert.deepEqual((await app.call<{ skills: unknown }>("assistant", "CREW")).skills, [{ name: skill.name, description: skill.description }]);
    const withSkill = (name: string, status = 201) => app.call("assistant/chat", "CREW", "POST", { skill: name, messages: [{ role: "user", content: "ร่างให้หน่อย" }] }, status);
    sent.length = 0;
    await ask("OWNER");
    assert.ok(sent[0].messages[0].content.includes(skill.description) && !sent[0].messages[0].content.includes(skill.content));
    assert.ok(sent[0].tools?.some((tool) => tool.function.name === "use_skill"));
    assert.match(sent[1].messages.filter((message) => message.role === "tool")[2].content, /ลงท้ายด้วยเบอร์โทรบริษัท/);
    sent.length = 0;
    await withSkill(skill.name);
    assert.ok(sent[0].messages[0].content.includes(skill.content));

    supportsTools = false;
    sent.length = 0;
    await ask("OWNER");
    assert.ok(sent[1].messages[0].content.includes(skill.content), "a model without tools gets the skills in full");
    await app.call(`ai-provider/skills/${added.id}`, "OWNER", "PATCH", { ...skill, isActive: false });
    await withSkill(skill.name, 409);
    await app.call(`ai-provider/skills/${added.id}`, "OWNER", "DELETE");
    assert.equal((await ask("OWNER")).reply, "คำตอบ");
    server.close();
    server.closeAllConnections();
    await ask("OWNER", 502);
  } finally {
    server.close();
    await app.call("ai-provider", "OWNER", "DELETE");
  }
});
