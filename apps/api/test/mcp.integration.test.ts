import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterAll, beforeAll, test } from "vitest";
import { startHarness, type Harness, type Role } from "./harness";

interface Tokens { access_token: string; refresh_token: string; scope: string; expires_in: number }
interface ToolResult { content: { type: string; text: string }[]; isError?: boolean }

let app: Harness;
/** Registered once: registration is limited to 10 a minute, as a real app registers only once. */
let shared = "";
const REDIRECT = "http://127.0.0.1:33418/callback";

beforeAll(async () => { app = await startHarness(); });
afterAll(async () => { await app?.stop(); });

const post = (path: string, body: Record<string, unknown>, form = false) => fetch(app.origin + path, {
  method: "POST",
  headers: { "content-type": form ? "application/x-www-form-urlencoded" : "application/json" },
  body: form ? new URLSearchParams(Object.entries(body).map(([key, value]) => [key, String(value)])).toString() : JSON.stringify(body),
});
const register = async (redirect = REDIRECT) => {
  const response = await post("/oauth/register", { client_name: "Claude Code (test)", redirect_uris: [redirect], token_endpoint_auth_method: "none" });
  assert.equal(response.status, 201);
  return ((await response.json()) as { client_id: string }).client_id;
};
const pkce = () => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};
const authorize = (params: Record<string, string>) => fetch(`${app.origin}/oauth/authorize?${new URLSearchParams(params)}`, { redirect: "manual" });

/** Walks the whole sign-in as the given person and returns the app's tokens and how to get more. */
const connect = async (role: Role, scope: "read" | "write") => {
  shared ||= await register();
  const client = shared;
  const { verifier, challenge } = pkce();
  const started = await authorize({ response_type: "code", client_id: client, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", state: "xyz", resource: `${app.origin}/mcp` });
  assert.equal(started.status, 302);
  const request = new URL(started.headers.get("location") ?? "").searchParams.get("request") ?? "";
  const consent = await app.call<{ clientName: string; redirectHost: string; local: boolean }>(`me/oauth/requests/${request}`, role);
  assert.equal(consent.clientName, "Claude Code (test)");
  assert.equal(consent.local, true);
  const { redirect } = await app.call<{ redirect: string }>(`me/oauth/requests/${request}/approve`, role, "POST", { scope }, 200);
  const back = new URL(redirect);
  assert.equal(back.origin + back.pathname, REDIRECT);
  assert.equal(back.searchParams.get("state"), "xyz");
  const code = back.searchParams.get("code") ?? "";
  const exchange = (overrides: Record<string, string> = {}) => post("/oauth/token", {
    grant_type: "authorization_code", code, redirect_uri: REDIRECT, client_id: client, code_verifier: verifier, ...overrides,
  }, true);
  return { client, request, exchange };
};
const tokensOf = async (response: Response) => {
  assert.equal(response.status, 200, await response.clone().text());
  return (await response.json()) as Tokens;
};
const withToken = (token: string, path: string, method = "GET", body?: unknown) => fetch(`${app.origin}/api/${path}`, {
  method, headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined,
});
const mcp = async (token: string) => {
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${app.origin}/mcp`), { requestInit: { headers: { authorization: `Bearer ${token}` } } }));
  const tool = async (name: string, args: Record<string, unknown> = {}) => {
    const result = (await client.callTool({ name, arguments: args })) as ToolResult;
    return { error: Boolean(result.isError), text: result.content.map((part) => part.text).join("\n") };
  };
  return { client, tool };
};

test("an app finds the sign-in on its own and is turned away without a token", async () => {
  const resource = (await (await fetch(`${app.origin}/.well-known/oauth-protected-resource`)).json()) as { resource: string; authorization_servers: string[] };
  assert.equal(resource.resource, `${app.origin}/mcp`);
  const server = (await (await fetch(`${app.origin}/.well-known/oauth-authorization-server`)).json()) as { token_endpoint: string; code_challenge_methods_supported: string[] };
  assert.equal(server.token_endpoint, `${app.origin}/oauth/token`);
  assert.deepEqual(server.code_challenge_methods_supported, ["S256"]);

  const bare = await post("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" });
  assert.equal(bare.status, 401);
  assert.match(bare.headers.get("www-authenticate") ?? "", /resource_metadata=".*\/\.well-known\/oauth-protected-resource"/);
  assert.equal((await withToken("rfa_" + "x".repeat(43), "customers")).status, 401);
});

test("registration and sign-in refuse unsafe return addresses and missing PKCE", async () => {
  assert.equal((await post("/oauth/register", { redirect_uris: ["http://evil.test/cb"] })).status, 400);
  assert.equal((await post("/oauth/register", { redirect_uris: ["https://ok.test/cb#x"] })).status, 400);
  const client = await register();
  const { challenge } = pkce();
  const base = { response_type: "code", client_id: client, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256" };
  assert.equal((await authorize({ ...base, redirect_uri: "http://127.0.0.1:1/other" })).status, 400);
  assert.equal((await authorize({ ...base, client_id: "nobody" })).status, 400);
  const plain = await authorize({ ...base, code_challenge_method: "plain" });
  assert.equal(new URL(plain.headers.get("location") ?? "").searchParams.get("error"), "invalid_request");
  const elsewhere = await authorize({ ...base, resource: "https://other.test/mcp" });
  assert.equal(new URL(elsewhere.headers.get("location") ?? "").searchParams.get("error"), "invalid_target");
});

test("a code works once, only with its verifier, and refresh tokens rotate", async () => {
  const wrong = await connect("SALES", "write");
  assert.equal((await wrong.exchange({ code_verifier: pkce().verifier })).status, 400);
  assert.equal((await wrong.exchange()).status, 400, "a code that met a wrong verifier is spent");
  await app.call(`me/oauth/requests/${wrong.request}/approve`, "SALES", "POST", { scope: "write" }, 404);

  const flow = await connect("SALES", "write");
  const first = await tokensOf(await flow.exchange());
  assert.equal(first.scope, "write");
  assert.equal((await flow.exchange()).status, 400);
  assert.equal((await withToken(first.access_token, "customers")).status, 200);

  const second = await tokensOf(await post("/oauth/token", { grant_type: "refresh_token", refresh_token: first.refresh_token, client_id: flow.client }, true));
  assert.equal((await post("/oauth/token", { grant_type: "refresh_token", refresh_token: first.refresh_token, client_id: flow.client }, true)).status, 400);
  assert.equal((await withToken(second.access_token, "customers")).status, 200);
  assert.equal((await post("/oauth/revoke", { token: second.access_token }, true)).status, 200);
  assert.equal((await withToken(second.access_token, "customers")).status, 401);
});

test("an app never gets more than its person, never people or keys, and nothing but reading on read", async () => {
  const owner = await tokensOf(await (await connect("OWNER", "write")).exchange());
  for (const path of ["users", "roles", "ai-provider", "mail-settings", "me/apps", "company"]) {
    assert.equal((await withToken(owner.access_token, path)).status, 403, path);
  }
  const reader = await tokensOf(await (await connect("SALES", "read")).exchange());
  assert.equal((await withToken(reader.access_token, "customers")).status, 200);
  assert.equal((await withToken(reader.access_token, "customers", "POST", { name: `อ่านอย่างเดียว ${app.key}` })).status, 403);
  const crew = await tokensOf(await (await connect("CREW", "write")).exchange());
  assert.equal((await withToken(crew.access_token, "customers")).status, 403);
});

test("over MCP an app searches the API and makes logged changes as its person", async () => {
  const sales = await tokensOf(await (await connect("SALES", "write")).exchange());
  const { client, tool } = await mcp(sales.access_token);
  try {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(({ name }) => name).sort(), ["execute", "search", "whoami"]);
    assert.equal(tools.find(({ name }) => name === "execute")?.annotations?.destructiveHint, true);
    assert.match((await tool("whoami")).text, /"role": "SALES"/);
    assert.match((await tool("search", { query: "customers" })).text, /POST \/api\/customers \{ name\?: /);
    assert.match((await tool("search", { query: "users" })).text, /No route matches/);
    const denied = await tool("execute", { method: "GET", path: "/api/users" });
    assert.ok(denied.error);

    const name = `ลูกค้าจาก MCP ${app.key}`;
    const created = await tool("execute", { method: "POST", path: "/api/customers", body: { name } });
    assert.equal(created.error, false, created.text);
    assert.equal(await app.db.customer.count({ where: { name } }), 1);
    const log = await app.db.activityLog.findFirst({ where: { action: "MCP", userId: app.ids.get("SALES") }, orderBy: { createdAt: "desc" } });
    assert.equal(log?.entity, "customers");
    assert.match(JSON.stringify(log?.detail), /Claude Code \(test\)/);
    assert.ok((await tool("execute", { method: "POST", path: "/api/customers", body: { name, bogus: 1 } })).error);
  } finally {
    await client.close();
  }

  const reader = await tokensOf(await (await connect("SALES", "read")).exchange());
  const read = await mcp(reader.access_token);
  try {
    assert.doesNotMatch((await read.tool("search", { query: "customers" })).text, /POST/);
    assert.match((await read.tool("execute", { method: "POST", path: "/api/customers", body: { name: "x" } })).text, /may only read/);
  } finally {
    await read.client.close();
  }
});

test("a person sees their apps and cuts one off at once", async () => {
  const flow = await connect("WAREHOUSE", "write");
  const tokens = await tokensOf(await flow.exchange());
  const apps = await app.call<{ id: string; name: string; scope: string }[]>("me/apps", "WAREHOUSE");
  assert.equal(apps.length, 1);
  assert.equal(apps[0].scope, "write");
  assert.deepEqual(await app.call("me/apps", "SALES").then((list) => (list as unknown as { id: string }[]).some(({ id }) => id === apps[0].id)), false);
  await app.call(`me/apps/${apps[0].id}`, "SALES", "DELETE", undefined, 404);
  await app.call(`me/apps/${apps[0].id}`, "WAREHOUSE", "DELETE");
  assert.equal((await withToken(tokens.access_token, "equipment")).status, 401);
  assert.equal((await post("/oauth/token", { grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: flow.client }, true)).status, 400);
});
