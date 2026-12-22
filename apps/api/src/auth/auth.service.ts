import { createHash, randomBytes } from "node:crypto";
import { Injectable, Logger } from "@nestjs/common";
import { Prisma, type User } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { PrismaService } from "../prisma/prisma.service";
import type { ClientInfo } from "./client";
import { type AgentScope, isRole, resolvePermissions, type PermissionMap, type Role } from "./permissions";

export const SESSION_COOKIE = "rentflow_session";
export const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;
const SEEN_EVERY_MS = 60_000;
export const publicUser = {
  id: true, email: true, name: true, role: true,
} satisfies Prisma.UserSelect;
export type PublicUser = Pick<User, keyof typeof publicUser> & { permissions: PermissionMap };
/** An app the person connected over OAuth, acting for them. */
export interface Agent { grantId: string; clientName: string; scope: AgentScope }
/** Access tokens of connected apps carry a prefix, so they can never be mistaken for a session. */
export const ACCESS_PREFIX = "rfa_";
export const REFRESH_PREFIX = "rfr_";

export const tokenHash = (token: string) => {
  return createHash("sha256").update(token).digest("hex");
};

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly dummyHash = bcrypt.hash(randomBytes(32).toString("hex"), 12);

  constructor(private readonly prisma: PrismaService) {}

  /** Read on every request so a change by the OWNER applies immediately. */
  private async permissions(role: Role) {
    const overrides = role === "OWNER" ? [] : await this.prisma.rolePermission.findMany({ where: { role } });
    return resolvePermissions(role, overrides);
  }

  async login(email: string, password: string, client: ClientInfo) {
    if (Buffer.byteLength(password, "utf8") > 72) return null;
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { ...publicUser, passwordHash: true, isActive: true },
    });
    const matched = await bcrypt.compare(password, user ? user.passwordHash : await this.dummyHash);
    if (!matched || !user?.isActive || !isRole(user.role)) {
      // Not awaited: a slower answer would reveal which addresses have an account.
      if (user) {
        this.prisma.signIn.create({ data: { ...client, userId: user.id, success: false } })
          .catch(() => this.logger.error("Could not record a failed sign-in"));
      }
      return null;
    }

    const token = randomBytes(32).toString("base64url");
    const signedIn = await this.prisma.$transaction(async (tx) => {
      // The account update takes the same row lock before it deletes sessions.
      // Recheck the hash under that lock without keeping it held during bcrypt.
      const [current] = await tx.$queryRaw<Pick<User, keyof typeof publicUser>[]>`
        SELECT "id", "email", "name", "role" FROM "users"
        WHERE "id" = ${user.id} AND "email" = ${user.email}
          AND "passwordHash" = ${user.passwordHash} AND "isActive" = true
        FOR UPDATE
      `;
      if (!current || !isRole(current.role)) return null;

      const now = new Date();
      await tx.session.deleteMany({ where: { userId: current.id, expiresAt: { lte: now } } });
      await tx.session.create({
        data: { ...client, tokenHash: tokenHash(token), userId: current.id, expiresAt: new Date(now.getTime() + SESSION_DURATION_MS) },
      });
      await tx.signIn.create({ data: { ...client, userId: current.id, success: true } });
      return { ...current, role: current.role };
    });
    if (!signedIn) return null;
    return { token, user: { ...signedIn, permissions: await this.permissions(signedIn.role) } };
  }

  async getUser(token: string, client?: ClientInfo) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: tokenHash(token) },
      select: { expiresAt: true, ip: true, lastSeenAt: true, user: { select: { ...publicUser, isActive: true } } },
    });
    if (!session || session.expiresAt <= new Date() || !session.user.isActive || !isRole(session.user.role)) return null;
    if (client && (session.ip !== client.ip || Date.now() - session.lastSeenAt.getTime() > SEEN_EVERY_MS)) {
      // updateMany: the session may be signed out in the meantime, which is not an error. Not worth delaying the request for.
      this.prisma.session.updateMany({
        where: { tokenHash: tokenHash(token) }, data: { ...client, model: client.model ?? undefined, lastSeenAt: new Date() },
      }).catch(() => this.logger.error("Could not record where a session is used"));
    }
    const { id, email, name, role } = session.user;
    return { id, email, name, role, permissions: await this.permissions(session.user.role) };
  }

  /** The person behind a connected app's access token, and what the app may do for them. */
  async getAgentUser(token: string): Promise<(PublicUser & { agent: Agent }) | null> {
    if (!new RegExp(`^${ACCESS_PREFIX}[A-Za-z0-9_-]{43}$`).test(token)) return null;
    const found = await this.prisma.oAuthToken.findUnique({
      where: { tokenHash: tokenHash(token) },
      select: {
        kind: true, expiresAt: true,
        grant: { select: { id: true, scope: true, lastUsedAt: true, client: { select: { name: true } }, user: { select: { ...publicUser, isActive: true } } } },
      },
    });
    if (!found || found.kind !== "ACCESS" || found.expiresAt <= new Date()) return null;
    const { grant } = found;
    if (!grant.user.isActive || !isRole(grant.user.role) || (grant.scope !== "read" && grant.scope !== "write")) return null;
    if (!grant.lastUsedAt || Date.now() - grant.lastUsedAt.getTime() > SEEN_EVERY_MS) {
      this.prisma.oAuthGrant.updateMany({ where: { id: grant.id }, data: { lastUsedAt: new Date() } })
        .catch(() => this.logger.error("Could not record when a connected app was used"));
    }
    const { id, email, name, role } = grant.user;
    return { id, email, name, role, permissions: await this.permissions(grant.user.role), agent: { grantId: grant.id, clientName: grant.client.name, scope: grant.scope } };
  }

  async logout(token: string) {
    await this.prisma.session.deleteMany({ where: { tokenHash: tokenHash(token) } });
  }
}
