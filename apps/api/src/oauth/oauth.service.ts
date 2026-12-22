import { ConflictException, HttpException, Injectable, NotFoundException } from "@nestjs/common";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { ACCESS_PREFIX, REFRESH_PREFIX, tokenHash } from "../auth/auth.service";
import type { AgentScope } from "../auth/permissions";
import { PrismaService } from "../prisma/prisma.service";

export const ACCESS_SECONDS = 60 * 60;
const REFRESH_DAYS = 30;
const REQUEST_MINUTES = 10;
const CODE_SECONDS = 60;
/** Clients nobody approved within a day are clutter; anyone can register one. */
const UNUSED_CLIENT_HOURS = 24;
export const SCOPES: readonly AgentScope[] = ["read", "write"];
const PKCE = /^[A-Za-z0-9._~-]{43,128}$/;

type Fields = Record<string, unknown>;

/** The address people and apps use: the first entry of WEB_ORIGIN, where nginx sends /mcp and /oauth to this API. */
export const publicOrigin = () => (process.env.WEB_ORIGIN ?? "http://localhost:3000").split(",")[0].trim().replace(/\/+$/, "");
export const mcpUrl = () => `${publicOrigin()}/mcp`;

/** An OAuth error in the shape clients read (RFC 6749 section 5.2). */
export const oauthError = (error: string, description: string, status = 400) => new HttpException({ error, error_description: description }, status);

const text = (value: unknown, max = 2000) => typeof value === "string" && value.length <= max ? value : undefined;

/** Apps on the person's own computer listen on loopback over http; anything else must be https. */
export const safeRedirect = (value: unknown) => {
  const raw = text(value, 500);
  if (!raw) return false;
  try {
    const url = new URL(raw);
    if (url.hash || url.username || url.password) return false;
    if (url.protocol === "https:") return true;
    return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch {
    return false;
  }
};

const s256 = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const scopeOf = (value: unknown): AgentScope => value === "read" ? "read" : "write";

@Injectable()
export class OAuthService {
  constructor(private readonly db: PrismaService) {}

  /** Dynamic Client Registration (RFC 7591). Public clients only: the code is protected by PKCE, not by a secret. */
  async register(body: Fields) {
    const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
    if (!uris.length || uris.length > 5 || !uris.every(safeRedirect)) {
      throw oauthError("invalid_redirect_uri", "redirect_uris must be https:// addresses or http://localhost / 127.0.0.1, without a fragment");
    }
    const method = body.token_endpoint_auth_method;
    if (method !== undefined && method !== "none") throw oauthError("invalid_client_metadata", "Only public clients (token_endpoint_auth_method none) are supported");
    const name = (text(body.client_name, 100) ?? "").trim() || "แอปที่ไม่ระบุชื่อ";
    await this.db.oAuthClient.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - UNUSED_CLIENT_HOURS * 3_600_000) }, grants: { none: {} } } });
    const client = await this.db.oAuthClient.create({ data: { name, redirectUris: uris as string[] } });
    return {
      client_id: client.id, client_name: name, redirect_uris: uris, client_id_issued_at: Math.floor(client.createdAt.getTime() / 1000),
      token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], scope: SCOPES.join(" "),
    };
  }

  /** Checks a sign-in from an app and keeps it for a person to approve. Returns where the browser goes next. */
  async authorize(query: Fields) {
    const client = typeof query.client_id === "string" ? await this.db.oAuthClient.findUnique({ where: { id: query.client_id } }) : null;
    if (!client) throw oauthError("invalid_client", "ไม่รู้จักแอปนี้ ให้เชื่อมต่อใหม่จากโปรแกรมของคุณ");
    const redirectUri = text(query.redirect_uri, 500);
    // Without an exact match, nothing may be sent anywhere, not even an error.
    if (!redirectUri || !(client.redirectUris as string[]).includes(redirectUri)) throw oauthError("invalid_request", "ที่อยู่ที่จะพากลับไม่ตรงกับที่แอปลงทะเบียนไว้");
    const state = text(query.state, 500);
    const back = (error: string, description: string) => {
      const url = new URL(redirectUri);
      url.searchParams.set("error", error);
      url.searchParams.set("error_description", description);
      if (state) url.searchParams.set("state", state);
      url.searchParams.set("iss", publicOrigin());
      return url.href;
    };
    if (query.response_type !== "code") return back("unsupported_response_type", "Only response_type=code is supported");
    const challenge = text(query.code_challenge, 128);
    if (!challenge || !PKCE.test(challenge) || query.code_challenge_method !== "S256") return back("invalid_request", "PKCE with code_challenge_method=S256 is required");
    const resource = text(query.resource, 500);
    if (resource && resource.replace(/\/+$/, "") !== mcpUrl()) return back("invalid_target", `This server only issues tokens for ${mcpUrl()}`);
    const wanted = text(query.scope, 100)?.split(" ").filter(Boolean) ?? [];
    if (wanted.some((scope) => !SCOPES.includes(scope as AgentScope))) return back("invalid_scope", `Scopes are ${SCOPES.join(", ")}`);
    const request = await this.db.oAuthRequest.create({
      data: {
        clientId: client.id, redirectUri, codeChallenge: challenge, state, resource,
        scope: wanted.length ? scopeOf(wanted.includes("write") ? "write" : "read") : null,
        expiresAt: new Date(Date.now() + REQUEST_MINUTES * 60_000),
      },
    });
    return `${publicOrigin()}/connect?request=${request.id}`;
  }

  /** What the consent page shows. Any signed-in person may look; the code goes to whoever approves. */
  async pending(id: string) {
    const request = await this.db.oAuthRequest.findFirst({
      where: { id, status: "PENDING", expiresAt: { gt: new Date() } },
      select: { id: true, redirectUri: true, scope: true, expiresAt: true, client: { select: { name: true } } },
    });
    if (!request) throw new NotFoundException("คำขอนี้หมดอายุหรือใช้ไปแล้ว ให้เชื่อมต่อใหม่จากโปรแกรมของคุณ");
    const target = new URL(request.redirectUri);
    return {
      id: request.id, clientName: request.client.name, redirectHost: target.host, local: target.protocol === "http:",
      scope: request.scope ?? "write", expiresAt: request.expiresAt,
    };
  }

  /** Approves once, for the signed-in person, and returns the app's address with a code that lives a minute. */
  async approve(id: string, userId: string, scope: AgentScope) {
    const code = randomBytes(32).toString("base64url");
    const claimed = await this.db.oAuthRequest.updateMany({
      where: { id, status: "PENDING", expiresAt: { gt: new Date() } },
      data: { status: "APPROVED", userId, scope, codeHash: tokenHash(code), expiresAt: new Date(Date.now() + CODE_SECONDS * 1000) },
    });
    if (!claimed.count) throw new ConflictException("คำขอนี้หมดอายุหรือใช้ไปแล้ว ให้เชื่อมต่อใหม่จากโปรแกรมของคุณ");
    const request = await this.db.oAuthRequest.findUniqueOrThrow({ where: { id } });
    const url = new URL(request.redirectUri);
    url.searchParams.set("code", code);
    if (request.state) url.searchParams.set("state", request.state);
    url.searchParams.set("iss", publicOrigin());
    return { redirect: url.href };
  }

  async deny(id: string) {
    const denied = await this.db.oAuthRequest.updateMany({ where: { id, status: "PENDING" }, data: { status: "DENIED" } });
    if (!denied.count) throw new ConflictException("คำขอนี้หมดอายุหรือใช้ไปแล้ว");
    const request = await this.db.oAuthRequest.findUniqueOrThrow({ where: { id } });
    const url = new URL(request.redirectUri);
    url.searchParams.set("error", "access_denied");
    if (request.state) url.searchParams.set("state", request.state);
    url.searchParams.set("iss", publicOrigin());
    return { redirect: url.href };
  }

  /** The token endpoint: a code for the first pair, a refresh token for the next one. Every refresh token works once. */
  async token(body: Fields) {
    const clientId = text(body.client_id, 100);
    if (!clientId) throw oauthError("invalid_client", "client_id is required", 401);
    if (body.grant_type === "authorization_code") {
      const code = text(body.code, 100);
      const verifier = text(body.code_verifier, 128);
      if (!code || !verifier || !PKCE.test(verifier)) throw oauthError("invalid_request", "code and code_verifier are required");
      const hash = tokenHash(code);
      // One use only, even when two requests race with the same code.
      const claimed = await this.db.oAuthRequest.updateMany({ where: { codeHash: hash, status: "APPROVED", expiresAt: { gt: new Date() } }, data: { status: "USED" } });
      const request = claimed.count ? await this.db.oAuthRequest.findUnique({ where: { codeHash: hash } }) : null;
      if (!request?.userId || request.clientId !== clientId || request.redirectUri !== body.redirect_uri || !same(s256(verifier), request.codeChallenge)) {
        throw oauthError("invalid_grant", "The code is wrong, used or expired");
      }
      const scope = scopeOf(request.scope);
      const grant = await this.db.oAuthGrant.upsert({
        where: { userId_clientId: { userId: request.userId, clientId } }, create: { userId: request.userId, clientId, scope }, update: { scope },
      });
      return this.issue(grant.id, scope);
    }
    if (body.grant_type === "refresh_token") {
      const refresh = text(body.refresh_token, 100);
      const found = refresh?.startsWith(REFRESH_PREFIX)
        ? await this.db.oAuthToken.findUnique({ where: { tokenHash: tokenHash(refresh) }, include: { grant: { include: { user: { select: { isActive: true } } } } } })
        : null;
      if (!found || found.kind !== "REFRESH" || found.expiresAt <= new Date() || found.grant.clientId !== clientId || !found.grant.user.isActive) {
        throw oauthError("invalid_grant", "The refresh token is wrong, used or expired");
      }
      const removed = await this.db.oAuthToken.deleteMany({ where: { tokenHash: found.tokenHash } });
      if (!removed.count) throw oauthError("invalid_grant", "The refresh token is wrong, used or expired");
      return this.issue(found.grantId, scopeOf(found.grant.scope));
    }
    throw oauthError("unsupported_grant_type", "grant_type must be authorization_code or refresh_token");
  }

  /** RFC 7009: always answers alike, so it says nothing about which tokens exist. */
  async revoke(body: Fields) {
    const token = text(body.token, 100);
    if (token) await this.db.oAuthToken.deleteMany({ where: { tokenHash: tokenHash(token) } });
    return {};
  }

  private async issue(grantId: string, scope: AgentScope) {
    const access = ACCESS_PREFIX + randomBytes(32).toString("base64url");
    const refresh = REFRESH_PREFIX + randomBytes(32).toString("base64url");
    const now = Date.now();
    await this.db.$transaction([
      this.db.oAuthToken.deleteMany({ where: { grantId, expiresAt: { lte: new Date(now) } } }),
      this.db.oAuthToken.createMany({
        data: [
          { tokenHash: tokenHash(access), grantId, kind: "ACCESS", expiresAt: new Date(now + ACCESS_SECONDS * 1000) },
          { tokenHash: tokenHash(refresh), grantId, kind: "REFRESH", expiresAt: new Date(now + REFRESH_DAYS * 86_400_000) },
        ],
      }),
    ]);
    return { access_token: access, token_type: "Bearer", expires_in: ACCESS_SECONDS, refresh_token: refresh, scope };
  }

  /** Apps the person connected, for the page where they can cut them off. */
  apps(userId: string) {
    return this.db.oAuthGrant.findMany({
      where: { userId }, orderBy: { createdAt: "desc" },
      select: { id: true, scope: true, createdAt: true, lastUsedAt: true, client: { select: { name: true, redirectUris: true } } },
    }).then((grants) => grants.map(({ client, ...grant }) => ({ ...grant, name: client.name, redirectHost: new URL((client.redirectUris as string[])[0]).host })));
  }

  async disconnect(id: string, userId: string) {
    const removed = await this.db.oAuthGrant.deleteMany({ where: { id, userId } });
    if (!removed.count) throw new NotFoundException("ไม่พบแอปนี้");
    return { removed: true };
  }
}
