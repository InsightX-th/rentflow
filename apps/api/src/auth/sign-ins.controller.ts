import { Controller, Get, Query } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { dayWindow, paging } from "../rentals/workflow";
import { browserName, countryName, deviceName } from "./client";

/** Addresses and devices are personal data: the resource is not in the permission table, so only an OWNER gets in. */
@Controller("sign-ins")
export class SignInsController {
  constructor(private readonly db: PrismaService) {}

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
