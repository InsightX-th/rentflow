import { Injectable, type OnApplicationBootstrap, RequestMethod } from "@nestjs/common";
import { INTERCEPTORS_METADATA, METHOD_METADATA, PATH_METADATA, ROUTE_ARGS_METADATA } from "@nestjs/common/constants";
import { RouteParamtypes } from "@nestjs/common/enums/route-paramtypes.enum";
import { DiscoveryService, HttpAdapterHost, MetadataScanner } from "@nestjs/core";
import { plainToInstance } from "class-transformer";
import { getMetadataStorage, validate, type ValidationError } from "class-validator";
import type { AddressInfo } from "node:net";
import { SESSION_COOKIE } from "../auth/auth.service";
import { canAccess } from "../auth/permissions";
import { PrismaService } from "../prisma/prisma.service";
import type { Asker } from "./assistant.tools";
import type { ToolSpec } from "./local-model";

type Dto = new () => object;
export interface Route { method: string; path: string; resource: string; pattern: RegExp; dto?: Dto; fields: string }
/** Who is asking, and how to reach the API as them. */
export interface Caller { asker: Asker; token: string; headers: Record<string, string> }
export interface Proposal { id: string; method: string; path: string; summary: string; body: unknown; expiresAt: Date }

/**
 * Never offered to the assistant, not even to an OWNER: sign-in, people and their rights, keys and the assistant itself.
 * A new route that touches any of these must be listed here.
 */
export const DENIED = new Set(["auth", "users", "roles", "company", "ai-provider", "mail-settings", "me", "assistant", "sign-ins"]);
const WRITES = ["POST", "PUT", "PATCH", "DELETE"];
const PROPOSAL_MINUTES = 10;
const READ_LIMIT = 12_000;
const SEGMENT = /^[A-Za-z0-9._~%-]+$/;

const list = (value: unknown): string[] => (Array.isArray(value) ? value : [value ?? ""]).map(String);
const join = (...parts: string[]) => `/${parts.flatMap((part) => part.split("/")).filter(Boolean).join("/")}`;
const shown = (value: unknown) => typeof value === "function" || (value && typeof value === "object" && !Array.isArray(value)) ? null : JSON.stringify(value);

/** One line per field, in the words of the validators, so a model knows what to send. */
const describe = (dto: Dto) => {
  const fields = new Map<string, { optional: boolean; rules: string[] }>();
  for (const rule of getMetadataStorage().getTargetValidationMetadatas(dto, "", true, false)) {
    const field = fields.get(rule.propertyName) ?? { optional: false, rules: [] };
    fields.set(rule.propertyName, field);
    if (rule.type === "conditionalValidation") field.optional = true;
    else if (rule.type === "nestedValidation") field.rules.push("object");
    else if (rule.name) {
      const args = (rule.constraints ?? []).map(shown).filter(Boolean).join(",");
      field.rules.push(`${rule.name}${args ? `(${args})` : ""}${rule.each ? "[each]" : ""}`);
    }
  }
  return [...fields].map(([name, { optional, rules }]) => `${name}${optional ? "?" : ""}: ${[...new Set(rules)].join(" ")}`).join("; ");
};

const messages = (errors: ValidationError[], prefix = ""): string[] => errors.flatMap((error) => [
  ...Object.values(error.constraints ?? {}).map((message) => `${prefix}${error.property}: ${message}`),
  ...messages(error.children ?? [], `${prefix}${error.property}.`),
]);

/**
 * Lets the assistant use the API itself, as the person asking: every look-up and change goes through the same route,
 * guard, permission check and validation as the screens do. Changes are only proposed here; a person confirms them.
 */
@Injectable()
export class AssistantApi implements OnApplicationBootstrap {
  private routes: Route[] = [];

  constructor(
    private readonly discovery: DiscoveryService, private readonly scanner: MetadataScanner,
    private readonly adapter: HttpAdapterHost, private readonly db: PrismaService,
  ) {}

  onApplicationBootstrap() {
    const routes: Route[] = [];
    for (const { metatype, instance } of this.discovery.getControllers()) {
      if (!metatype || !instance) continue;
      const prototype = Object.getPrototypeOf(instance) as Record<string, unknown>;
      for (const name of this.scanner.getAllMethodNames(prototype)) {
        const handler = prototype[name] as (...args: unknown[]) => unknown;
        const verb = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
        if (verb === undefined) continue;
        const args = (Reflect.getMetadata(ROUTE_ARGS_METADATA, metatype, name) ?? {}) as Record<string, { index: number; data?: unknown }>;
        const kinds = Object.keys(args).map((key) => Number(key.split(":")[0]));
        // Files and PDFs need a person at the screen.
        if (kinds.includes(RouteParamtypes.RESPONSE) || Reflect.getMetadata(INTERCEPTORS_METADATA, handler)) continue;
        const bodyArg = Object.entries(args).find(([key, arg]) => Number(key.split(":")[0]) === RouteParamtypes.BODY && arg.data === undefined)?.[1];
        const types = (Reflect.getMetadata("design:paramtypes", prototype, name) ?? []) as unknown[];
        const bodyType = bodyArg ? types[bodyArg.index] : undefined;
        const dto = typeof bodyType === "function" && bodyType !== Object ? bodyType as Dto : undefined;
        for (const base of list(Reflect.getMetadata(PATH_METADATA, metatype))) {
          for (const sub of list(Reflect.getMetadata(PATH_METADATA, handler))) {
            const path = join("api", base, sub);
            const resource = path.split("/")[2] ?? "";
            if (!resource || DENIED.has(resource)) continue;
            const pattern = new RegExp(`^${path.split("/").map((part) => part.startsWith(":") ? "[^/]+" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("/")}$`);
            routes.push({ method: RequestMethod[verb], path, resource, pattern, dto, fields: dto ? describe(dto) : "" });
          }
        }
      }
    }
    // A fixed path wins over one with a parameter at the same place, as in the router.
    this.routes = routes.sort((a, b) => (a.path.match(/:/g)?.length ?? 0) - (b.path.match(/:/g)?.length ?? 0));
  }

  /** The routes a person may use, for tests and for the list the model reads. */
  allowed(asker: Asker) {
    return this.routes.filter(({ method, path }) => canAccess(asker, path.replace(/:[^/]+/g, "x"), method));
  }

  /** Finds the route a concrete path belongs to, or explains why there is none. */
  find(method: string, target: string): { route: Route; url: string } | { error: string } {
    const upper = method.toUpperCase();
    // Checked before parsing, because URL would quietly resolve "/api/x/../users" to "/api/users".
    if (/\.\.|\\|\/\//.test(target)) return { error: "The path must look like /api/section/... with no dots or special characters" };
    let url: URL;
    try {
      url = new URL(target, "http://api.local");
    } catch {
      return { error: "Invalid path" };
    }
    const segments = url.pathname.split("/").slice(1);
    if (url.origin !== "http://api.local" || !url.pathname.startsWith("/api/") || segments.some((part) => !SEGMENT.test(part) || part === "." || part === "..")) {
      return { error: "The path must look like /api/section/... with no dots or special characters" };
    }
    if (DENIED.has(segments[1] ?? "")) return { error: "This section is not available to the assistant" };
    const route = this.routes.find((item) => item.method === upper && item.pattern.test(url.pathname));
    return route ? { route, url: url.pathname + url.search } : { error: `No ${upper} route matches ${url.pathname}; call api_routes to see what exists` };
  }

  specs(asker: Asker): ToolSpec[] {
    const mine = this.allowed(asker);
    if (!mine.length) return [];
    const tool = (name: string, description: string, properties: Record<string, object>, required: string[]): ToolSpec => ({
      type: "function", function: { name, description, parameters: { type: "object", properties, required } },
    });
    return [
      tool("api_routes", "List the RentFlow API routes this person may use, with the fields each one accepts. Call it before api_read or propose_change.",
        { search: { type: "string", description: "Part of a path, such as customers. Leave out for all." } }, []),
      tool("api_read", "GET one API route as this person and return its JSON.",
        { path: { type: "string", description: "Concrete path with query, such as /api/customers?search=abc" } }, ["path"]),
      ...(mine.some(({ method }) => WRITES.includes(method)) ? [tool("propose_change",
        "Propose one create, edit or delete. Nothing is saved: the person sees a card and confirms it themselves.",
        {
          method: { type: "string", enum: WRITES }, path: { type: "string", description: "Concrete path, such as /api/customers/abc" },
          body: { type: "object", description: "JSON body with only the fields the route accepts" },
          summary: { type: "string", description: "One sentence in the person's language saying exactly what will change" },
        }, ["method", "path", "summary"])] : []),
    ];
  }

  /** Runs one of the tools above. `proposals` collects what was proposed during this question. */
  async run(name: string, input: Record<string, unknown>, caller: Caller, proposals: Proposal[], limit: number): Promise<unknown> {
    const { asker } = caller;
    if (name === "api_routes") {
      const search = typeof input.search === "string" ? input.search.trim().toLowerCase() : "";
      return this.allowed(asker).filter(({ path }) => !search || path.toLowerCase().includes(search))
        .map(({ method, path, fields }) => `${method} ${path}${fields ? ` { ${fields} }` : ""}`).join("\n").slice(0, READ_LIMIT);
    }
    if (name === "api_read") {
      const found = this.find("GET", typeof input.path === "string" ? input.path : "");
      if ("error" in found) return found;
      if (!canAccess(asker, found.url.split("?")[0], "GET")) return { error: "Not available to this user" };
      const { status, data } = await this.send("GET", found.url, undefined, caller);
      return status < 400 ? data : { error: `The API answered ${status}`, detail: data };
    }
    if (name === "propose_change") {
      if (proposals.length >= limit) return { error: `At most ${limit} proposals per question` };
      const method = typeof input.method === "string" ? input.method.toUpperCase() : "";
      const summary = typeof input.summary === "string" ? input.summary.trim().slice(0, 300) : "";
      if (!WRITES.includes(method) || !summary) return { error: "method and summary are required" };
      const found = this.find(method, typeof input.path === "string" ? input.path : "");
      if ("error" in found) return found;
      if (!canAccess(asker, found.url.split("?")[0], method)) return { error: "This person may not make this change" };
      const body = input.body && typeof input.body === "object" && !Array.isArray(input.body) && Object.keys(input.body).length ? input.body : undefined;
      if (found.route.dto) {
        const errors = await validate(plainToInstance(found.route.dto, body ?? {}), { whitelist: true, forbidNonWhitelisted: true });
        if (errors.length) return { error: "The body does not fit this route", problems: messages(errors).slice(0, 20), fields: found.route.fields };
      } else if (body && method !== "DELETE") {
        return { error: "This route takes no body" };
      }
      const action = await this.db.assistantAction.create({
        data: { userId: asker.id, method, path: found.url, body: body as object | undefined, summary, expiresAt: new Date(Date.now() + PROPOSAL_MINUTES * 60_000) },
      });
      proposals.push({ id: action.id, method, path: found.url, summary, body: body ?? null, expiresAt: action.expiresAt });
      return { proposed: true, note: "Not saved yet. Tell the person what you proposed and that they confirm it on the card; never say it is done." };
    }
    return { error: "Unknown tool" };
  }

  /** Calls this API on this machine as the person, so every guard runs as if they used the screen. */
  async send(method: string, path: string, body: unknown, { token, headers }: Caller) {
    const address = this.adapter.httpAdapter.getHttpServer().address() as AddressInfo;
    const host = ["::", "0.0.0.0"].includes(address.address) ? "127.0.0.1" : address.family === "IPv6" ? `[${address.address}]` : address.address;
    const response = await fetch(`http://${host}:${address.port}${path}`, {
      method, redirect: "error", signal: AbortSignal.timeout(30_000),
      headers: { ...headers, cookie: `${SESSION_COOKIE}=${token}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let data: unknown = text.slice(0, READ_LIMIT);
    if (response.headers.get("content-type")?.includes("json")) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
    return { status: response.status, data };
  }
}
