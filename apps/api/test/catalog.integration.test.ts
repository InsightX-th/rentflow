import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, test } from "vitest";
import { day } from "./browser";
import { startHarness, type Harness, type Row } from "./harness";

let app: Harness;
let key: string;
let parent: Row;
let used: Row;
let storage: Server;
/** Objects in the fake bucket, by path; `failing` makes every write fail like an unreachable bucket. */
const objects = new Map<string, Buffer>();
let failing = false;
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

const product = (suffix: string, extra: Record<string, unknown> = {}) => ({
  sku: `C-${key}-${suffix}`, name: `ลำโพง ${key}`, brand: "B", model: "M", category: "line-array", dailyRate: 1000, totalQty: 2, conditionPercent: 100, ...extra,
});
const upload = async (path: string, role: "OWNER" | "SALES", bytes: Uint8Array<ArrayBuffer>, type: string) => {
  const form = new FormData();
  form.append("file", new Blob([bytes], { type }), "photo");
  return app.request(`/api/${path}`, role, "POST", form);
};

/** Minimal path-style S3: PUT stores, GET returns, DELETE forgets. */
const startStorage = async () => {
  storage = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const path = (request.url ?? "").split("?")[0] ?? "";
      if (request.method === "PUT") {
        if (failing) return void response.writeHead(500).end();
        objects.set(path, Buffer.concat(chunks));
        return void response.writeHead(200, { etag: "\"x\"" }).end();
      }
      if (request.method === "DELETE") {
        objects.delete(path);
        return void response.writeHead(204).end();
      }
      const body = objects.get(path);
      if (!body) return void response.writeHead(404).end();
      response.writeHead(200, { "content-type": "application/octet-stream", "content-length": body.length }).end(body);
    });
  });
  await new Promise<void>((resolve) => storage.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(storage.address() as AddressInfo).port}`;
};

/** Sends a whole product the way the form does: JSON plus PNG files. */
const saveProduct = (body: Record<string, unknown>, files: number, id?: string, role: "OWNER" | "SALES" = "OWNER") => {
  const form = new FormData();
  form.append("product", JSON.stringify(body));
  for (let n = 0; n < files; n++) form.append("files", new Blob([png], { type: "image/png" }), `p${n}.png`);
  return app.request(id ? `/api/equipment/products/${id}` : "/api/equipment/products", role, id ? "PUT" : "POST", form);
};
const condition = (sku: string, extra: Record<string, unknown> = {}) => ({
  sku, conditionPercent: 100, rateType: "DAILY", dailyRate: 1000, promoRate: null, totalQty: 2, cover: { file: 0 }, gallery: [], ...extra,
});
const shared = (slug: string) => ({ name: `ชุด ${key}`, slug, brand: "B", model: "M", category: "line-array", spec: [], removedConditionIds: [] });

beforeAll(async () => {
  const endpoint = await startStorage();
  app = await startHarness({ env: { S3_ENDPOINT: endpoint, S3_REGION: "garage", S3_BUCKET: "test", S3_ACCESS_KEY_ID: "test", S3_SECRET_ACCESS_KEY: "test" } });
  key = app.key.slice(0, 6);
  await app.db.companyProfile.deleteMany();
  parent = await app.call("equipment", "OWNER", "POST", product("NEW", { conditionPercent: 100 }), 201);
});
afterAll(async () => {
  await app?.stop();
  storage?.close();
});

test("a promotional rate must undercut the normal one and is what bookings charge", async () => {
  await app.call("equipment", "OWNER", "POST", product("BAD", { promoRate: 1000 }), 400);
  await app.call(`equipment/${parent.id}`, "OWNER", "PATCH", { promoRate: 1200 }, 400);
  await app.call(`equipment/${parent.id}`, "OWNER", "PATCH", { conditionPercent: 101 }, 400);
  // Every condition states how good it is: it can be changed but never left blank.
  await app.call("equipment", "OWNER", "POST", product("NONE", { conditionPercent: undefined }), 400);
  await app.call(`equipment/${parent.id}`, "OWNER", "PATCH", { conditionPercent: null }, 400);
  const promoted = await app.call(`equipment/${parent.id}`, "OWNER", "PATCH", { promoRate: 800 });
  assert.equal(Number(promoted.promoRate), 800);
  // Lowering the normal rate below the promotion is refused too.
  await app.call(`equipment/${parent.id}`, "OWNER", "PATCH", { dailyRate: 700 }, 400);

  const customer = await app.call("customers", "SALES", "POST", { name: `ลูกค้า ${key}`, creditDays: 0 });
  const project = await app.call("projects", "SALES", "POST", { code: `C-${key}`, name: `งาน ${key}`, customerId: customer.id, startDate: day(1), endDate: day(2), status: "INQUIRY" });
  await app.call("rentals", "SALES", "POST", { projectId: project.id, equipmentId: parent.id, qty: 1, startDate: day(1), endDate: day(2) });
  const pricing = await app.call<{ lines: { dailyRate: number; unitPrice: number }[] }>(`projects/${project.id}/pricing`, "SALES");
  assert.equal(pricing.lines[0].dailyRate, 800);
  assert.equal(pricing.lines[0].unitPrice, 800);

  await app.call(`equipment/${parent.id}`, "OWNER", "PATCH", { promoRate: null });
  assert.equal((await app.call<{ lines: { unitPrice: number }[] }>(`projects/${project.id}/pricing`, "SALES")).lines[0].unitPrice, 1000);
});

test("a flat price is charged once per booking, whatever its length", async () => {
  const flat = await app.call("equipment", "OWNER", "POST", product("FLAT", { rateType: "FLAT", dailyRate: 5000, promoRate: 4500 }), 201);
  await app.call(`equipment/${flat.id}`, "OWNER", "PATCH", { rateType: "HOURLY" }, 400);
  const customer = await app.call("customers", "SALES", "POST", { name: `เหมา ${key}`, creditDays: 0 });
  const project = await app.call("projects", "SALES", "POST", { code: `F-${key}`, name: `เหมา ${key}`, customerId: customer.id, startDate: day(1), endDate: day(6), status: "INQUIRY" });
  await app.call("rentals", "SALES", "POST", { projectId: project.id, equipmentId: flat.id, qty: 2, startDate: day(1), endDate: day(6) });
  const pricing = await app.call<{ lines: { multiplier: number; unitPrice: number; rateType: string }[]; total: number }>(`projects/${project.id}/pricing`, "SALES");
  assert.deepEqual([pricing.lines[0].rateType, pricing.lines[0].multiplier, pricing.lines[0].unitPrice, pricing.total], ["FLAT", 1, 4500, 9000]);
  const quotation = await app.call<{ items: { description: string }[] }>(`rentals/quotations/from-project/${project.id}`, "SALES", "POST");
  assert.match(quotation.items[0].description, /เหมาจ่าย/);
});

test("conditions of one product hang one level under it", async () => {
  used = await app.call("equipment", "OWNER", "POST", product("USED", { conditionPercent: 80, dailyRate: 700, parentId: parent.id }), 201);
  await app.call("equipment", "OWNER", "POST", product("DEEP", { parentId: used.id }), 400);
  await app.call(`equipment/${parent.id}`, "OWNER", "PATCH", { parentId: parent.id }, 400);
  await app.call(`equipment/${parent.id}`, "OWNER", "PATCH", { parentId: used.id }, 400);

  const list = await app.call<{ items: (Row & { variants: Row[] })[] }>(`equipment?rootOnly=true&search=C-${key}-USED`, "SALES");
  assert.deepEqual(list.items.map((row) => row.id), [parent.id]);
  assert.deepEqual(list.items[0].variants.map((row) => [row.id, row.conditionPercent]), [[used.id, 80]]);

  const detail = await app.call<Row & { parent: Row & { variants: Row[] } }>(`equipment/${used.id}`, "SALES");
  assert.equal(detail.parent.id, parent.id);
  assert.deepEqual(detail.parent.variants.map((row) => row.id), [used.id]);

  await app.call(`equipment/${parent.id}`, "OWNER", "DELETE", undefined, 409);
});

test("the form is offered the brands, models and categories already in use", async () => {
  const options = await app.call<{ brands: string[]; models: string[]; categories: string[] }>("equipment/options", "SALES");
  assert.ok(options.brands.includes("B") && options.models.includes("M") && options.categories.includes("line-array"));
  assert.equal(options.brands.filter((brand) => brand === "B").length, 1);
});

test("a product has one unique URL slug on its top-level equipment", async () => {
  const slug = `spk-${key}`;
  assert.equal((await app.call(`equipment/${parent.id}`, "OWNER", "PATCH", { slug })).slug, slug);
  await app.call(`equipment/${parent.id}`, "OWNER", "PATCH", { slug: "Not A Slug" }, 400);
  await app.call(`equipment/${used.id}`, "OWNER", "PATCH", { slug: `${slug}-used` }, 400);
  await app.call("equipment", "OWNER", "POST", product("DUP", { slug }), 409);
});

test("subcategories and attributes are stored and offered back to the form", async () => {
  const spec = [{ name: "กำลังขับ", value: "1800W" }, { name: "น้ำหนัก", value: "25 kg" }];
  const saved = await app.call(`equipment/${parent.id}`, "OWNER", "PATCH", { subcategory: "active", spec });
  assert.deepEqual([saved.subcategory, saved.spec], ["active", spec]);
  await app.call(`equipment/${parent.id}`, "OWNER", "PATCH", { spec: [{ name: "", value: "x" }] }, 400);
  await app.call(`equipment/${parent.id}`, "OWNER", "PATCH", { spec: { power: "1800W" } }, 400);
  const options = await app.call<{ subcategories: Record<string, string[]>; attributes: string[] }>("equipment/options", "SALES");
  assert.ok(options.subcategories["line-array"]?.includes("active"));
  assert.ok(options.attributes.includes("กำลังขับ"));
});

test("a category can be deleted only while no equipment uses it", async () => {
  const used = await app.call("catalog/categories", "OWNER", "POST", { name: "ไลน์อาเรย์", slug: "line-array" });
  const spare = await app.call("catalog/categories", "OWNER", "POST", { name: `ว่าง ${key}`, slug: `spare-${key}` });
  assert.ok((await app.call<{ categories: string[] }>("equipment/options", "SALES")).categories.includes(`spare-${key}`));
  await app.call(`catalog/categories/${used.id}`, "OWNER", "DELETE", undefined, 409);
  await app.call(`catalog/categories/${spare.id}`, "SALES", "DELETE", undefined, 403);
  await app.call(`catalog/categories/${spare.id}`, "OWNER", "DELETE");
  assert.equal(await app.db.category.count({ where: { id: spare.id } }), 0);
});

test("photos are checked by their content, and a storage failure leaves no row behind", async () => {
  assert.equal((await upload(`equipment/${used.id}/images`, "SALES", png, "image/png")).status, 403);
  const text = await upload(`equipment/${used.id}/images`, "OWNER", new TextEncoder().encode("<svg></svg>"), "image/png");
  assert.equal(text.status, 400);
  failing = true;
  assert.ok((await upload(`equipment/${used.id}/images`, "OWNER", png, "image/png")).status >= 500);
  failing = false;
  assert.equal(await app.db.equipmentImage.count({ where: { equipmentId: used.id } }), 0);
  const saved = await upload(`equipment/${used.id}/images`, "OWNER", png, "image/png");
  assert.equal(saved.status, 201);
  const image = await saved.json() as Row;
  const back = await app.request(`/api/equipment/${used.id}/images/${image.id}`, "SALES");
  assert.deepEqual(new Uint8Array(await back.arrayBuffer()), png);
  await app.call(`equipment/${used.id}/images/missing`, "SALES", "GET", undefined, 404);
});

test("a product is saved whole: every condition and photo, or nothing", async () => {
  const before = objects.size;
  assert.equal((await saveProduct({ ...shared(`set-${key}`), conditions: [condition(`P-${key}-A`)] }, 1, undefined, "SALES")).status, 403);
  // The second condition reuses an existing SKU: nothing is created and the photos sent are removed again.
  const clash = await saveProduct({ ...shared(`set-${key}`), conditions: [condition(`P-${key}-A`), condition(parent.sku as string, { cover: { file: 1 } })] }, 2);
  assert.equal(clash.status, 409);
  assert.equal(await app.db.equipment.count({ where: { sku: `P-${key}-A` } }), 0);
  assert.equal(objects.size, before);
  // A condition without a cover is refused before anything is uploaded.
  const coverless = await saveProduct({ ...shared(`set-${key}`), conditions: [condition(`P-${key}-A`, { cover: null })] }, 0);
  assert.equal(coverless.status, 400);
  assert.equal(objects.size, before);

  const created = await saveProduct({
    ...shared(`set-${key}`), spec: [{ name: "กำลังขับ", value: "1800W" }],
    conditions: [condition(`P-${key}-A`, { gallery: [{ file: 1 }] }), condition(`P-${key}-B`, { conditionPercent: 80, rateType: "FLAT", cover: { file: 2 } })],
  }, 3);
  assert.equal(created.status, 201, await created.clone().text());
  const { id } = await created.json() as { id: string };
  const detail = await app.call<Row & { slug: string; variants: Row[]; images: Row[] }>(`equipment/${id}`, "SALES");
  assert.equal(detail.slug, `set-${key}`);
  assert.equal(detail.images.length, 2);
  assert.deepEqual(detail.variants.map((row) => [row.sku, row.conditionPercent, row.rateType]), [[`P-${key}-B`, 80, "FLAT"]]);
  assert.equal(objects.size, before + 3);

  // Edit: keep only the cover, drop condition B, change the count; its photos leave storage too.
  const variant = detail.variants[0]!;
  const edited = await saveProduct({
    ...shared(`set-${key}`), removedConditionIds: [variant.id],
    conditions: [condition(`P-${key}-A`, { id, totalQty: 5, cover: { image: detail.images[0]!.id } })],
  }, 0, id);
  assert.equal(edited.status, 200, await edited.clone().text());
  const after = await app.call<Row & { variants: Row[]; images: Row[]; totalQty: number }>(`equipment/${id}`, "SALES");
  assert.deepEqual([after.variants.length, after.images.length, after.totalQty], [0, 1, 5]);
  assert.equal(objects.size, before + 1);
});
