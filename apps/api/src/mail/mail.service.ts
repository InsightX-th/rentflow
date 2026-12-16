import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import type { MailSettings } from "@prisma/client";
import { isRole, resolvePermissions } from "../auth/permissions";
import { mailPurpose, unseal } from "../common/credentials";
import { AlertsService } from "../operations/alerts.service";
import { PrismaService } from "../prisma/prisma.service";
import { alertMail, type MailContent } from "./mail.template";
import { sendMail, type SendResult } from "./resend";

const CHECK_EVERY = Number(process.env.MAIL_CHECK_MS) || 300_000;
const DIGEST_HOUR = Number(process.env.MAIL_DIGEST_HOUR ?? 8);

/** Demo accounts and names that can never be on the internet. Sending there only hurts the sender's reputation. */
export const deliverable = (address: string): boolean => !/(@|\.)(demo|local|localhost|test|invalid|example|example\.(com|net|org))$/i.test(address.trim());
export const wants = (user: { role: string; mailUrgent: boolean | null; mailDigest: boolean | null }) => {
  const usual = user.role === "OWNER";
  return { urgent: user.mailUrgent ?? usual, digest: user.mailDigest ?? usual };
};
/** A shortage that grows from 2 to 3 is still the same shortage. */
export const alertKey = (id: string): string => id.startsWith("short:") ? id.split(":").slice(0, 2).join(":") : id;
/** Day and hour in Thailand. */
export const thaiClock = (now: Date) => {
  const shifted = new Date(now.getTime() + 7 * 3_600_000).toISOString();
  return { day: shifted.slice(0, 10), hour: Number(shifted.slice(11, 13)) };
};

@Injectable()
export class MailService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MailService.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly db: PrismaService, private readonly alerts: AlertsService) {}

  onModuleInit() {
    this.timer = setInterval(() => { void this.check(); }, CHECK_EVERY);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Never throws: a mail problem must not take the API down. */
  async check(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const settings = await this.db.mailSettings.findUnique({ where: { id: "default" } });
      if (settings?.enabled && settings.apiKey) await this.deliver(settings);
    } catch {
      this.logger.error("Could not send alerts. Check the mail configuration and database.");
    } finally {
      this.running = false;
    }
  }

  private async deliver(settings: MailSettings) {
    const { day, hour } = thaiClock(new Date());
    const [users, overrides] = await Promise.all([
      this.db.user.findMany({ where: { isActive: true }, orderBy: { id: "asc" }, include: { mailedAlerts: true } }), this.db.rolePermission.findMany(),
    ]);
    for (const user of users) {
      const { urgent, digest } = wants(user);
      const to = user.mailTo ?? user.email;
      if (!isRole(user.role) || !(urgent || digest) || !deliverable(to)) continue;
      const permissions = resolvePermissions(user.role, overrides.filter((row) => row.role === user.role));
      const alerts = await this.alerts.list({ id: user.id, role: user.role, permissions }, Infinity);

      if (urgent) {
        const current = new Map(alerts.filter(({ tone }) => tone === "error").map((alert) => [alertKey(alert.id), alert]));
        // Solved problems are forgotten, so they are news again if they come back.
        const solved = user.mailedAlerts.filter((row) => !current.has(row.alertKey)).map((row) => row.alertKey);
        if (solved.length) await this.db.mailedAlert.deleteMany({ where: { userId: user.id, alertKey: { in: solved } } });
        const fresh = [...current].filter(([key]) => !user.mailedAlerts.some((row) => row.alertKey === key));
        if (fresh.length) {
          const result = await this.send(settings, to, fresh.map(([, alert]) => alert), fresh.length === 1 ? fresh[0][1].title : `มี ${fresh.length} เรื่องด่วนที่ต้องจัดการ`, "เพิ่งพบในระบบ");
          if (result.ok) await this.db.mailedAlert.createMany({ data: fresh.map(([key]) => ({ userId: user.id, alertKey: key })), skipDuplicates: true });
          else if (result.stop) return;
        }
      }
      if (digest && hour >= DIGEST_HOUR && user.mailDigestOn !== day) {
        const result = alerts.length ? await this.send(settings, to, alerts.slice(0, 50), `สรุปประจำวัน ${alerts.length} เรื่อง`, "ทุกเรื่องที่ยังค้างอยู่เช้านี้ เรื่องด่วนอยู่บนสุด") : { ok: true as const };
        if (result.ok) await this.db.user.update({ where: { id: user.id }, data: { mailDigestOn: day } });
        else if (result.stop) return;
      }
    }
  }

  /** Sends one mail and keeps the outcome where the owner can see it. */
  async send(settings: MailSettings, to: string, alerts: MailContent["alerts"], heading: string, intro: string): Promise<SendResult> {
    const company = await this.db.companyProfile.findFirst({ select: { nameTh: true, nameEn: true } });
    const brand = company?.nameTh || company?.nameEn || "RentFlow";
    const sender = { ...settings, apiKey: unseal(settings.apiKey, mailPurpose) };
    const result = await sendMail(sender, { to, subject: `${heading} · ${brand}`, ...alertMail({ brand, siteUrl: settings.siteUrl, heading, intro, alerts }) });
    await this.db.mailSettings.update({
      where: { id: "default" }, data: result.ok ? { lastSentAt: new Date(), lastError: null, lastErrorAt: null } : { lastError: result.reason, lastErrorAt: new Date() },
    });
    return result;
  }
}
