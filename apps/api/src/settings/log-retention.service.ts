import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

const CHECK_EVERY = 3_600_000;

/** Deletes activity and sign-in rows older than the owner's limit. No limit (the default) keeps everything. */
@Injectable()
export class LogRetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LogRetentionService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly db: PrismaService) {}

  onModuleInit() {
    this.timer = setInterval(() => { void this.check(); }, CHECK_EVERY);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private olderThan(days: number) {
    return { createdAt: { lt: new Date(Date.now() - days * 86_400_000) } };
  }

  async days(): Promise<number | null> {
    const company = await this.db.companyProfile.findUnique({ where: { id: "default" }, select: { logRetentionDays: true } });
    return company?.logRetentionDays ?? null;
  }

  async countExpired(days: number): Promise<number> {
    const where = this.olderThan(days);
    const [activity, signIns] = await Promise.all([this.db.activityLog.count({ where }), this.db.signIn.count({ where })]);
    return activity + signIns;
  }

  /** Never throws: the next round tries again. */
  async check(): Promise<void> {
    try {
      const days = await this.days();
      if (days === null) return;
      const where = this.olderThan(days);
      await this.db.$transaction([this.db.activityLog.deleteMany({ where }), this.db.signIn.deleteMany({ where })]);
    } catch {
      this.logger.error("Could not delete old log entries");
    }
  }
}
