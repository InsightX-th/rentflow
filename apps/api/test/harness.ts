import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer, type AddressInfo } from "node:net";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";

export const roles = ["OWNER", "PROJECT_MANAGER", "SALES", "WAREHOUSE", "TECHNICIAN", "FINANCE", "CREW"] as const;
export type Role = (typeof roles)[number];
/** Loosely typed JSON record; pass a type argument to `call` when a test reads more fields. */
export interface Row { id: string; status?: string; [key: string]: unknown }

export interface Harness {
  db: PrismaClient;
  key: string;
  origin: string;
  ids: Map<Role, string>;
  credentials: (role: Role) => { email: string; password: string };
  request: (path: string, role?: Role, method?: string, body?: unknown) => Promise<Response>;
  call: <T = Row>(path: string, role?: Role, method?: string, body?: unknown, status?: number) => Promise<T>;
  stop: () => Promise<void>;
}

const testDatabase = (): string => {
  const url = new URL(process.env.TEST_DATABASE_URL ?? "");
  assert.match(url.hostname, /^(127\.0\.0\.1|localhost)$/);
  assert.equal(url.pathname, "/rentflow_workflow_test", "integration tests only run against rentflow_workflow_test");
  return url.href;
};

const freePort = () => new Promise<number>((done, fail) => {
  const server = createServer().once("error", fail).listen(0, "127.0.0.1", () => {
    const { port } = server.address() as AddressInfo;
    server.close(() => done(port));
  });
});

/** Starts the built API (and optionally the built web app) with one signed-in user per role. */
export const startHarness = async ({ web = false, env: extra = {} }: { web?: boolean; env?: Record<string, string> } = {}): Promise<Harness> => {
  const ports = { api: await freePort(), web: web ? await freePort() : undefined };
  const databaseUrl = testDatabase();
  const apiUrl = `http://127.0.0.1:${ports.api}`;
  const origin = ports.web ? `http://127.0.0.1:${ports.web}` : apiUrl;
  const apiPath = ports.web ? "/api/proxy/" : "/api/";
  const db = new PrismaClient({ datasourceUrl: databaseUrl });
  // Empty on purpose: the real keys in the root .env would demand a solved challenge from every test.
  const turnstile = { TURNSTILE_SECRET_KEY: "", NUXT_PUBLIC_TURNSTILE_SITE_KEY: "" };
  // Nor may tests write photos into the real bucket configured there.
  const storage = { S3_ENDPOINT: "", S3_BUCKET: "", S3_ACCESS_KEY_ID: "", S3_SECRET_ACCESS_KEY: "" };
  // The API also loads the root .env, which on a server says NODE_ENV=production and API_HOST; those
  // would refuse logins without Turnstile and bind elsewhere, so the test run sets its own.
  const env = { ...turnstile, ...storage, NODE_ENV: "test", API_HOST: "127.0.0.1", PATH: process.env.PATH, HOME: process.env.HOME, DATABASE_URL: databaseUrl, WEB_ORIGIN: origin,
    RENTFLOW_ENCRYPTION_KEY: randomBytes(32).toString("hex"), ...extra };
  const processes: ChildProcess[] = [spawn(process.execPath, [resolve("dist/src/main.js")], {
    env: { ...env, PORT: String(ports.api) }, stdio: ["ignore", "ignore", "inherit"],
  })];
  if (ports.web) processes.push(spawn(process.execPath, [resolve("../web/.output/server/index.mjs")], {
    env: { ...env, PORT: String(ports.web), HOST: "127.0.0.1", NUXT_API_BASE: `${apiUrl}/api` }, stdio: ["ignore", "ignore", "inherit"],
  }));
  const stop = async () => {
    processes.forEach((child) => child.kill());
    await db.$disconnect();
  };

  const cookies = new Map<Role, string>();
  const request: Harness["request"] = (path, role, method = "GET", body) => {
    const headers: Record<string, string> = { origin };
    const cookie = role && cookies.get(role);
    if (cookie) headers.cookie = cookie;
    // FormData sets its own multipart content type with the boundary.
    if (body instanceof FormData) return fetch(origin + path, { method, headers, body, redirect: "manual" });
    if (body !== undefined) headers["content-type"] = "application/json";
    return fetch(origin + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
  };
  const call = async <T = Row>(path: string, role: Role = "OWNER", method = "GET", body?: unknown, status?: number): Promise<T> => {
    const response = await request(apiPath + path, role, method, body);
    const text = await response.text();
    const expected = status ?? (method === "POST" ? 201 : 200);
    assert.equal(response.status, expected, `${method} ${path}: ${text.slice(0, 400)}`);
    return JSON.parse(text || "null") as T;
  };

  try {
    let ready = false;
    for (let attempt = 0; attempt < 80 && !ready; attempt++) {
      ready = (await fetch(`${origin}/api/auth/me`).catch(() => null))?.status === 401;
      if (!ready) await delay(250);
    }
    assert.ok(ready, "Test API or web app did not start");

    const key = randomBytes(6).toString("hex");
    const password = randomBytes(24).toString("base64url");
    const passwordHash = await hash(password, 4);
    const ids = new Map<Role, string>();
    const credentials = (role: Role) => ({ email: `${role.toLowerCase()}-${key}@example.test`, password });
    for (const role of roles) {
      const { email } = credentials(role);
      ids.set(role, (await db.user.create({ data: { name: `${role} ${key}`, email, passwordHash, role } })).id);
      const response = await request("/api/auth/login", undefined, "POST", { email, password });
      const cookie = response.headers.get("set-cookie") ?? "";
      assert.match(cookie, /rentflow_session=.*HttpOnly.*SameSite=Lax/i);
      cookies.set(role, cookie.split(";")[0]);
    }
    return { db, key, origin, ids, credentials, request, call, stop };
  } catch (error) {
    await stop();
    throw error;
  }
};
