import { BadGatewayException, BadRequestException, Body, ConflictException, Controller, Get, Post, Put, Req } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { IsBoolean, IsEmail, IsUrl, Matches, MaxLength, ValidateIf } from "class-validator";
import type { SessionRequest } from "../auth/session.guard";
import { mailPurpose, seal } from "../common/credentials";
import { PrismaService } from "../prisma/prisma.service";
import { deliverable, MailService, wants } from "./mail.service";

const filled = (_object: object, value: unknown) => value !== "";

class MailSettingsDto {
  @IsBoolean() enabled!: boolean;
  /** Empty keeps the saved key. */
  @Matches(/^[\x21-\x7E]*$/, { message: "คีย์ API มีตัวอักษรที่ใช้ไม่ได้" }) @MaxLength(200) apiKey!: string;
  /** Ends up inside a mail header. */
  @Matches(/^[^"<>\\\r\n]*$/, { message: "ชื่อผู้ส่งมีอักขระที่ใช้ไม่ได้" }) @MaxLength(80) senderName!: string;
  @IsEmail({}, { message: "อีเมลผู้ส่งไม่ถูกต้อง" }) @MaxLength(254) senderEmail!: string;
  @IsUrl({ protocols: ["http", "https"], require_protocol: true, require_tld: false, disallow_auth: true }, { message: "ที่อยู่เว็บต้องขึ้นต้นด้วย http:// หรือ https://" })
  @MaxLength(200) siteUrl!: string;
}

class MyMailDto {
  @IsBoolean() urgent!: boolean;
  @IsBoolean() digest!: boolean;
  /** Empty = the sign-in address. */
  @ValidateIf(filled) @IsEmail({}, { message: "รูปแบบอีเมลไม่ถูกต้อง" }) @MaxLength(254) address!: string;
}

/** OWNER-only: "mail-settings" is not in the permission map. */
@Controller("mail-settings")
export class MailSettingsController {
  constructor(private readonly db: PrismaService, private readonly mail: MailService) {}

  @Get()
  async find() {
    const [saved, users] = await Promise.all([
      this.db.mailSettings.findUnique({ where: { id: "default" } }),
      this.db.user.findMany({ where: { isActive: true }, select: { email: true, role: true, mailTo: true, mailUrgent: true, mailDigest: true } }),
    ]);
    const asked = users.filter((user) => wants(user).urgent || wants(user).digest);
    return {
      enabled: saved?.enabled ?? false, hasKey: Boolean(saved?.apiKey), senderName: saved?.senderName ?? "", senderEmail: saved?.senderEmail ?? "",
      siteUrl: saved?.siteUrl || (process.env.WEB_ORIGIN?.split(",")[0].trim() ?? "http://localhost:3000"),
      lastSentAt: saved?.lastSentAt ?? null, lastError: saved?.lastError ?? null, lastErrorAt: saved?.lastErrorAt ?? null,
      recipients: asked.filter((user) => deliverable(user.mailTo ?? user.email)).length, unreachable: asked.filter((user) => !deliverable(user.mailTo ?? user.email)).length,
    };
  }

  @Put()
  async save(@Body() { apiKey, siteUrl, ...body }: MailSettingsDto, @Req() req: SessionRequest) {
    const saved = await this.db.mailSettings.findUnique({ where: { id: "default" } });
    if (body.enabled && !apiKey && !saved?.apiKey) throw new BadRequestException("กรุณากรอกคีย์ API ของ Resend ก่อนเปิดใช้งาน");
    const data = { ...body, siteUrl: siteUrl.replace(/\/+$/, ""), ...(apiKey ? { apiKey: seal(apiKey, mailPurpose) } : {}), lastError: null, lastErrorAt: null };
    await this.db.$transaction([
      this.db.mailSettings.upsert({ where: { id: "default" }, create: data, update: data }),
      this.db.activityLog.create({ data: { userId: req.user.id, action: "UPDATE", entity: "mail_settings" } }),
    ]);
    return this.find();
  }

  /** To the owner's own address, with what is saved. */
  @Post("test")
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async test(@Req() req: SessionRequest) {
    const settings = await this.db.mailSettings.findUnique({ where: { id: "default" } });
    if (!settings?.apiKey) throw new ConflictException("บันทึกคีย์ API ก่อนส่งทดสอบ");
    const { mailTo, email } = await this.db.user.findUniqueOrThrow({ where: { id: req.user.id } });
    const to = mailTo ?? email;
    if (!deliverable(to)) throw new ConflictException(`ส่งไปที่ ${to} ไม่ได้เพราะไม่ใช่อีเมลจริง ตั้งอีเมลรับแจ้งเตือนของคุณก่อน`);
    const result = await this.mail.send(settings, to, [
      { tone: "success", title: "ตั้งค่าอีเมลสำเร็จ", detail: "แจ้งเตือนจากระบบจะส่งมาในรูปแบบนี้", at: new Date(), to: "/settings?tab=mail" },
    ], "ทดสอบการส่งอีเมล", `ส่งโดย ${req.user.name}`);
    if (!result.ok) throw new BadGatewayException(result.reason);
    return { to };
  }
}

/** The signed-in person's own choices. */
@Controller("me/mail")
export class MyMailController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  async find(@Req() req: SessionRequest) {
    const [user, settings] = await Promise.all([
      this.db.user.findUniqueOrThrow({ where: { id: req.user.id } }), this.db.mailSettings.findUnique({ where: { id: "default" }, select: { enabled: true, apiKey: true } }),
    ]);
    return { ...wants(user), address: user.mailTo ?? "", email: user.email, reachable: deliverable(user.mailTo ?? user.email), ready: Boolean(settings?.enabled && settings.apiKey) };
  }

  @Put()
  async save(@Body() { urgent, digest, address }: MyMailDto, @Req() req: SessionRequest) {
    const mailTo = address.trim().toLowerCase() || null;
    if ((urgent || digest) && !deliverable(mailTo ?? req.user.email)) throw new BadRequestException(`ส่งไปที่ ${mailTo ?? req.user.email} ไม่ได้ กรุณาใส่อีเมลจริงที่จะใช้รับแจ้งเตือน`);
    await this.db.user.update({ where: { id: req.user.id }, data: { mailUrgent: urgent, mailDigest: digest, mailTo } });
    return this.find(req);
  }
}
