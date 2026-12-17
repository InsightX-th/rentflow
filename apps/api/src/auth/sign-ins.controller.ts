import { Controller, Get, Query } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { dayWindow, paging } from "../rentals/workflow";
import { browserName, countryName, deviceName } from "./client";

/** An open tab asks for alerts every two minutes, so a longer silence means nobody is looking at it. */
const IN_USE_MS = 5 * 60_000;

/** Addresses and devices are personal data: the resource is not in the permission table, so only an OWNER gets in. */
@Controller("sign-ins")
export class SignInsController {
  constructor(private readonly db: PrismaService) {}

  /** Who is signed in now: one row per account, address and device, however many sessions that is. */
  @Get("active")
  async active(@Query("page") page?: string) {
    const { take, skip } = paging(page, "50");
    const sessions = await this.db.session.findMany({
      where: { expiresAt: { gt: new Date() }, user: { isActive: true } },
      orderBy: { lastSeenAt: "desc" },
      select: { ip: true, country: true, userAgent: true, model: true, lastSeenAt: true, user: { select: { id: true, name: true, email: true } } },
    });
    const place = ({ country, userAgent, model, ...session }: (typeof sessions)[number]) => {
      const device = deviceName(userAgent, model);
      return {
        ...session, id: [session.user.id, session.ip, device].join("|"), device, browser: browserName(userAgent), country: countryName(country),
        status: Date.now() - session.lastSeenAt.getTime() < IN_USE_MS ? "IN_USE" : "IDLE",
      };
    };
    const places = new Map<string, ReturnType<typeof place>>();
    // Newest first, so the first one seen of each place is the current one.
    for (const row of sessions.map(place)) if (!places.has(row.id)) places.set(row.id, row);
    return [...places.values()].slice(skip, skip + take);
  }

  @Get()
  async list(@Query("page") page?: string, @Query("from") from?: string, @Query("to") to?: string) {
    const { take, skip } = paging(page, "50");
    const rows = await this.db.signIn.findMany({
      where: { createdAt: dayWindow(from, to) },
      take, skip, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: { id: true, success: true, ip: true, country: true, userAgent: true, model: true, createdAt: true,
        user: { select: { id: true, name: true, email: true } } },
    });
    return rows.map(({ success, country, userAgent, model, ...row }) => ({
      ...row, status: success ? "SIGNED_IN" : "SIGN_IN_FAILED",
      country: countryName(country), device: deviceName(userAgent, model), browser: browserName(userAgent),
    }));
  }
}
