import { Body, Controller, ForbiddenException, Get, HttpCode, Post, Req, Res, UnauthorizedException } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { AuthService, SESSION_COOKIE, SESSION_DURATION_MS } from "./auth.service";
import { clientInfo } from "./client";
import { Public } from "./public.decorator";
import { passedTurnstile } from "./turnstile";
import { LoginDto } from "./dto/login.dto";
import type { SessionRequest } from "./session.guard";

const cookieOptions = () => {
  return { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" || process.env.COOKIE_SECURE === "true", path: "/" };
};

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post("login")
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    if (!await passedTurnstile(dto.turnstileToken)) throw new ForbiddenException("ยืนยันตัวตนไม่สำเร็จ กรุณาลองใหม่");
    const result = await this.auth.login(dto.email, dto.password, clientInfo(request));
    if (!result) throw new UnauthorizedException("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
    response.cookie(SESSION_COOKIE, result.token, { ...cookieOptions(), maxAge: SESSION_DURATION_MS });
    response.setHeader("Cache-Control", "no-store");
    return { user: result.user };
  }

  @Get("me")
  me(@Req() request: SessionRequest, @Res({ passthrough: true }) response: Response) {
    response.setHeader("Cache-Control", "no-store");
    return request.user;
  }

  @Post("logout")
  @HttpCode(204)
  async logout(@Req() request: SessionRequest, @Res({ passthrough: true }) response: Response) {
    await this.auth.logout(request.sessionToken);
    response.clearCookie(SESSION_COOKIE, cookieOptions());
  }
}
