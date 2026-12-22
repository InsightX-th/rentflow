import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, test } from "vitest";
import { startHarness, type Harness, type Role } from "./harness";

interface Sent { tools?: { function: { name: string } }[]; messages: { role: string; content: string }[] }
interface Chat { reply: string; actions: { id: string; method: string; path: string; summary: string }[] }

let app: Harness;
let server: Server;
const sent: Sent[] = [];
/** Tool calls the fake model makes in answer to the next question. */
let calls: { name: string; input: object }[] = [];

beforeAll(async () => {
  app = await startHarness();
  server = createServer((request, response) => {
    let text = "";
    request.on("data", (chunk) => { text += String(chunk); }).on("end", () => {
      const body = JSON.parse(text) as Sent;
      sent.push(body);
      const reply = (message: object) => response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ choices: [{ message }] }));
      if (body.messages.at(-1)?.role === "user" && calls.length) {
        return reply({ content: "", tool_calls: calls.map(({ name, input }, index) => ({ id: `c${index}`, type: "function", function: { name, arguments: JSON.stringify(input) } })) });
      }
      reply({ content: "เสนอให้แล้ว กดยืนยันบนการ์ด" });
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await app.call("ai-provider", "OWNER", "PUT", {
    baseUrl, apiKey: "", headers: [], name: "Local", models: [{ id: "m", name: "", contextWindow: null, maxOutput: null, effort: "" }],
  }, 200);
});
afterAll(async () => {
  server?.close();
  // Other files share this database and expect no AI to be set up.
  await app?.db.aiProvider.deleteMany();
  await app?.stop();
});

/** Asks once with the given tool calls and returns the reply and what each tool answered. */
const ask = async (role: Role, next: { name: string; input: object }[]) => {
  calls = next;
  sent.length = 0;
  const chat = await app.call<Chat>("assistant/chat", role, "POST", { messages: [{ role: "user", content: "ช่วยจัดการให้หน่อย" }] });
  const results = (sent[1]?.messages ?? []).filter((message) => message.role === "tool").map((message) => message.content);
  return { chat, results, tools: (sent[0]?.tools ?? []).map((tool) => tool.function.name) };
};
const propose = (method: string, path: string, body: object, summary = "สร้างลูกค้าใหม่") => ({ name: "propose_change", input: { method, path, body, summary } });

test("the assistant sees only routes the person may use, never people, rights or keys", async () => {
  const owner = await ask("OWNER", [{ name: "api_routes", input: {} }, { name: "api_read", input: { path: "/api/ai-provider" } }, { name: "api_read", input: { path: "/api/users" } }]);
  assert.ok(["api_routes", "api_read", "propose_change"].every((name) => owner.tools.includes(name)));
  assert.match(owner.results[0], /POST \/api\/customers \{ name\?: /);
  assert.doesNotMatch(owner.results[0], /\/api\/(users|roles|ai-provider|mail-settings|auth|assistant|company)\b/);
  assert.match(owner.results[1], /not available to the assistant/);
  assert.match(owner.results[2], /not available to the assistant/);

  const crew = await ask("CREW", [{ name: "api_read", input: { path: "/api/customers" } }, propose("POST", "/api/customers", { name: "x" })]);
  assert.match(crew.results[0], /Not available to this user/);
  assert.match(crew.results[1], /may not make this change/);
  assert.equal(crew.chat.actions.length, 0);
});

test("a change waits for its person, runs once, and is logged", async () => {
  const name = `ลูกค้าจาก AI ${app.key}`;
  const { chat, results } = await ask("SALES", [propose("POST", "/api/customers", { name })]);
  assert.match(results[0], /Not saved yet/);
  assert.equal(chat.actions.length, 1);
  const [action] = chat.actions;
  assert.equal(await app.db.customer.count({ where: { name } }), 0, "nothing is saved before the person confirms");

  await app.call(`assistant/actions/${action.id}/confirm`, "PROJECT_MANAGER", "POST", undefined, 404);
  const done = await app.call<{ status: string }>(`assistant/actions/${action.id}/confirm`, "SALES", "POST");
  assert.equal(done.status, "DONE");
  assert.equal(await app.db.customer.count({ where: { name } }), 1);
  await app.call(`assistant/actions/${action.id}/confirm`, "SALES", "POST", undefined, 409);
  await app.call(`assistant/actions/${action.id}/reject`, "SALES", "POST", undefined, 409);
  const log = await app.db.activityLog.findFirst({ where: { action: "ASSISTANT", entityId: action.id } });
  assert.equal(log?.userId, app.ids.get("SALES"));
  assert.equal(log?.entity, "customers");
});

test("bad bodies, read-only people, rejected, expired and lost rights never reach the data", async () => {
  const bad = await ask("SALES", [propose("POST", "/api/customers", { name: "x", bogus: 1 }), propose("POST", "/api/customers/../users", { name: "x" })]);
  assert.match(bad.results[0], /does not fit/);
  assert.match(bad.results[1], /no dots/);
  const finance = await ask("FINANCE", [propose("POST", "/api/customers", { name: "x" })]);
  assert.match(finance.results[0], /may not make this change/);

  const many = await ask("SALES", Array.from({ length: 5 }, (_, index) => propose("POST", "/api/customers", { name: `หลายราย ${index} ${app.key}` })));
  assert.equal(many.chat.actions.length, 3);
  const [rejected, expired, lost] = many.chat.actions;

  await app.call(`assistant/actions/${rejected.id}/reject`, "SALES", "POST");
  await app.call(`assistant/actions/${rejected.id}/confirm`, "SALES", "POST", undefined, 409);

  await app.db.assistantAction.update({ where: { id: expired.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await app.call(`assistant/actions/${expired.id}/confirm`, "SALES", "POST", undefined, 409);

  await app.db.assistantAction.update({ where: { id: lost.id }, data: { userId: app.ids.get("FINANCE") } });
  await app.call(`assistant/actions/${lost.id}/confirm`, "FINANCE", "POST", undefined, 403);
  assert.equal(await app.db.customer.count({ where: { name: { startsWith: "หลายราย" } } }), 0);
});
