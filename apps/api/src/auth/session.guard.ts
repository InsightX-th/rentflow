import { ForbiddenException, Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { AuthService, SESSION_COOKIE, type PublicUser } from "./auth.service";
import { clientInfo } from "./client";
import { canAccess, isReadMethod, isRole } from "./permissions";
import { IS_PUBLIC_KEY } from "./public.decorator";

export interface SessionRequest extends Request {
  sessionToken: string;
  user: PublicUser;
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
    // The page render asks /auth/me without a visitor behind it; only requests that name one say where the session is used.
    const user = token ? await this.auth.getUser(token, request.get("x-client-ip") ? clientInfo(request) : undefined) : null;
    if (!token || !user || !isRole(user.role)) throw new UnauthorizedException("กรุณาเข้าสู่ระบบ");

    const path = request.originalUrl.split("?")[0];
    if (!canAccess(user, path, request.method)) throw new ForbiddenException("บัญชีนี้ไม่มีสิทธิ์ทำรายการ");
    request.user = user;
    request.sessionToken = token;
    return true;
  }
}
