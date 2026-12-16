import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { startHarness, type Harness } from "./harness";

interface Mail { from: string; to: string[]; subject: string; html: string; text: string; auth?: string; agent?: string; idempotency?: string }
let app: Harness;
let resend: Server;
let answer = 200;
const received: Mail[] = [];
const to = (name: string) => `${name}-${app.key}@company.co.th`;
const sentTo = (name: string) => received.filter((mail) => mail.to[0] === to(name));
const settings = { enabled: true, apiKey: "re_test", senderName: "ร้านเช่า", senderEmail: "noreply@rent.co.th", siteUrl: "https://rent.co.th/" };

beforeAll(async () => {
  resend = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => { body += String(chunk); }).on("end", () => {
      if (request.url === "/emails" && answer === 200) {
        const { authorization: auth, "user-agent": agent, "idempotency-key": idempotency } = request.headers;
        received.push({ ...JSON.parse(body) as Mail, auth, agent, idempotency: String(idempotency) });
      }
      response.writeHead(answer, { "content-type": "application/json" }).end(JSON.stringify(answer === 200 ? { id: "1" } : { name: "validation_error", message: "The rent.co.th domain is not verified." }));
    });
  });
  await new Promise<void>((done) => resend.listen(0, "127.0.0.1", done));
  app = await startHarness({ env: { RESEND_API_URL: `http://127.0.0.1:${(resend.address() as AddressInfo).port}`, MAIL_CHECK_MS: "200", MAIL_DIGEST_HOUR: "0" } });
  await app.db.mailSettings.deleteMany();
});
afterAll(async () => {
  await app?.db.mailSettings.deleteMany();
  await app?.stop();
  resend?.close();
});

test("each person chooses for themselves; owners get mail unless they say no", async () => {
  const mine = (role: "OWNER" | "FINANCE" | "SALES") => app.call<Record<string, unknown>>("me/mail", role);
  assert.deepEqual([(await mine("OWNER")).urgent, (await mine("SALES")).urgent, (await mine("OWNER")).ready], [true, false, false]);
  // The test accounts sign in with addresses that cannot receive mail.
  await app.call("me/mail", "SALES", "PUT", { urgent: true, digest: false, address: "" }, 400);
  await app.call("me/mail", "SALES", "PUT", { urgent: true, digest: false, address: "not-an-address" }, 400);
  await app.call("me/mail", "OWNER", "PUT", { urgent: true, digest: true, address: to("owner") });
  await app.call("me/mail", "FINANCE", "PUT", { urgent: true, digest: false, address: to("finance") });
  await app.call("me/mail", "SALES", "PUT", { urgent: true, digest: false, address: to("sales") });
});

test("settings: owner only, the key never comes back, and a name cannot add mail headers", async () => {
  await app.call("mail-settings", "FINANCE", "GET", undefined, 403);
  await app.call("mail-settings", "OWNER", "PUT", { ...settings, apiKey: "" }, 400);
  await app.call("mail-settings", "OWNER", "PUT", { ...settings, senderName: "x\r\nBcc: a@b.co" }, 400);
  await app.call("mail-settings/test", "OWNER", "POST", undefined, 409);
  const saved = await app.call<{ hasKey: boolean; recipients: number; siteUrl: string }>("mail-settings", "OWNER", "PUT", { ...settings, enabled: false });
  assert.deepEqual([saved.hasKey, saved.recipients, saved.siteUrl, JSON.stringify(saved).includes("re_test")], [true, 3, "https://rent.co.th", false]);
  assert.match((await app.db.mailSettings.findFirstOrThrow()).apiKey, /^rf:v1:/);
  assert.deepEqual(await app.call("mail-settings/test", "OWNER", "POST"), { to: to("owner") });
  const [mail] = received;
  assert.deepEqual([mail.from, mail.auth, Boolean(mail.agent)], ['"ร้านเช่า" <noreply@rent.co.th>', "Bearer re_test", true]);
  assert.match(mail.subject, /ทดสอบการส่งอีเมล/);
  received.length = 0;
});

test("urgent problems go out once, to whoever may see them, and again only if they return", async () => {
  const customer = await app.db.customer.create({ data: { name: `<b>ลูกค้า</b> ${app.key}` } });
  const invoice = { number: `M-${app.key}`, customerId: customer.id, status: "SENT", issueDate: new Date(Date.now() - 20 * 86_400_000), dueDate: new Date(Date.now() - 5 * 86_400_000), subtotal: 100, vat: 7, total: 107 };
  const late = await app.db.invoice.create({ data: invoice });
  await app.call("mail-settings", "OWNER", "PUT", settings);
  const about = (name: string) => sentTo(name).filter((mail) => mail.text.includes(`/invoices/${late.id}`) && !mail.subject.includes("สรุปประจำวัน"));
  await expect.poll(() => [about("owner").length, about("finance").length], { timeout: 8000 }).toEqual([1, 1]);
  assert.ok(about("finance")[0].html.includes(`https://rent.co.th/invoices/${late.id}`));
  assert.ok(about("finance")[0].html.includes("&lt;b&gt;ลูกค้า") && !about("finance")[0].html.includes("<b>ลูกค้า"));
  await new Promise((done) => setTimeout(done, 1000));
  assert.deepEqual([about("owner").length, about("finance").length, about("sales").length], [1, 1, 0], "one mail each, none to sales");
  assert.equal(sentTo("owner").filter((mail) => mail.subject.includes("สรุปประจำวัน")).length, 1, "one summary a day");
  assert.equal(sentTo("finance").filter((mail) => mail.subject.includes("สรุปประจำวัน")).length, 0);

  await app.db.invoice.update({ where: { id: late.id }, data: { status: "PAID", paid: 107 } });
  await expect.poll(() => app.db.mailedAlert.count({ where: { alertKey: `invoice:${late.id}` } }), { timeout: 8000 }).toBe(0);
  await app.db.invoice.update({ where: { id: late.id }, data: { status: "SENT", paid: 0 } });
  await expect.poll(() => about("finance").length, { timeout: 8000 }).toBe(2);
  await app.db.invoice.delete({ where: { id: late.id } });
});

test("a refusal is explained to the owner, and the mail goes out once it is fixed", async () => {
  const task = async (title: string) => app.db.task.create({ data: { title, dueAt: new Date(Date.now() - 60_000), createdById: app.ids.get("OWNER")! } });
  answer = 403;
  const first = await task(`ค้าง ${app.key}`);
  await expect.poll(async () => (await app.call<{ lastError: string | null }>("mail-settings")).lastError, { timeout: 8000 }).toBe("โดเมนของอีเมลผู้ส่งยังไม่ได้ยืนยันใน Resend");
  await app.call("mail-settings/test", "OWNER", "POST", undefined, 502);
  answer = 200;
  await expect.poll(() => sentTo("owner").filter((mail) => mail.text.includes(first.title)).length, { timeout: 8000 }).toBe(1);
  await expect.poll(async () => (await app.call<{ lastError: string | null }>("mail-settings")).lastError, { timeout: 8000 }).toBeNull();

  await app.call("mail-settings", "OWNER", "PUT", { ...settings, apiKey: "", enabled: false });
  const second = await task(`หลังปิด ${app.key}`);
  await new Promise((done) => setTimeout(done, 800));
  assert.equal(received.some((mail) => mail.text.includes(second.title)), false, "nothing goes out when switched off");
  await app.db.task.deleteMany({ where: { id: { in: [first.id, second.id] } } });
});
