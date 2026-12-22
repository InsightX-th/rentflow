import { ForbiddenException, Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { ACCESS_PREFIX, type Agent, AuthService, SESSION_COOKIE, type PublicUser } from "./auth.service";
import { clientInfo } from "./client";
import { agentMay, canAccess, isReadMethod, isRole } from "./permissions";
import { IS_PUBLIC_KEY } from "./public.decorator";

export interface SessionRequest extends Request {
  sessionToken: string;
  user: PublicUser;
  /** Set when a connected app, not the person at a screen, sent the request. */
  agent?: Agent;
}

const readCookie = (header: string | undefined) => {
  const prefix = SESSION_COOKIE + "=";
  return header?.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix))?.slice(prefix.length);
};

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    const origin = request.get("origin");
    if (origin && !isReadMethod(request.method)) {
      const allowed = (process.env.WEB_ORIGIN ?? "http://localhost:3000,http://127.0.0.1:3000").split(",").map((value) => value.trim());
      if (!allowed.includes(origin)) throw new ForbiddenException("ต้นทางของคำขอไม่ถูกต้อง");
    }

    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])) return true;

    const token = readCookie(request.headers.cookie) ?? request.get("authorization")?.match(/^Bearer ([A-Za-z0-9_-]+)$/i)?.[1];
    const agentUser = token?.startsWith(ACCESS_PREFIX) ? await this.auth.getAgentUser(token) : null;
    // Only a request that names its visitor says where the session is used.
    const user = agentUser ?? (token && !agentUser ? await this.auth.getUser(token, request.get("x-client-ip") ? clientInfo(request) : undefined) : null);
    if (!token || !user || !isRole(user.role)) throw new UnauthorizedException("กรุณาเข้าสู่ระบบ");

    const path = request.originalUrl.split("?")[0];
    if (!canAccess(user, path, request.method)) throw new ForbiddenException("บัญชีนี้ไม่มีสิทธิ์ทำรายการ");
    // A connected app gets at most the person's rights, minus what no app may touch and, when it may only read, every change.
    if (agentUser && !agentMay(path, request.method, agentUser.agent.scope)) throw new ForbiddenException("แอปที่เชื่อมต่อไม่มีสิทธิ์ทำรายการนี้");
    if (agentUser) request.agent = agentUser.agent;
    request.user = user;
    request.sessionToken = token;
    return true;
  }
}
