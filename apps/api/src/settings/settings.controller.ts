import { BadRequestException, Body, Controller, Get, Param, Put, Query, Req } from "@nestjs/common";
import { configurableResources, isRole, resolvePermissions, roles } from "../auth/permissions";
import type { SessionRequest } from "../auth/session.guard";
import { PrismaService } from "../prisma/prisma.service";
import { LogRetentionService } from "./log-retention.service";
import { CompanyDto, ExpiredLogsQuery, LogRetentionDto, RentalRulesDto, RolePermissionsDto } from "./settings.dto";

/** OWNER-only: "roles" is not in the permission map, so no other role can reach or be granted it. */
@Controller("roles")
export class RolesController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  async list() {
    const overrides = await this.db.rolePermission.findMany();
    return {
      resources: configurableResources,
      roles: roles.map((role) => ({
        role, permissions: resolvePermissions(role, overrides.filter((row) => row.role === role)),
      })),
    };
  }

  @Put(":role")
  async save(@Param("role") role: string, @Body() body: RolePermissionsDto, @Req() req: SessionRequest) {
    if (!isRole(role) || role === "OWNER") throw new BadRequestException("ปรับสิทธิ์ของบทบาทนี้ไม่ได้");
    const readOnly = new Set(configurableResources.filter((item) => item.readOnly).map((item) => item.resource));
    for (const { resource, level } of body.permissions) {
      if (level === "WRITE" && readOnly.has(resource)) throw new BadRequestException("ส่วนนี้ดูได้อย่างเดียว");
    }
    await this.db.$transaction([
      ...body.permissions.map(({ resource, level }) => this.db.rolePermission.upsert({
        where: { role_resource: { role, resource } }, create: { role, resource, level }, update: { level },
      })),
      this.db.activityLog.create({ data: { userId: req.user.id, action: "UPDATE", entity: "role_permissions", entityId: role } }),
    ]);
    return { role, permissions: resolvePermissions(role, await this.db.rolePermission.findMany({ where: { role } })) };
  }
}

/** OWNER-only for the same reason as RolesController. */
@Controller("company")
export class CompanyController {
  constructor(private readonly db: PrismaService, private readonly logs: LogRetentionService) {}

  @Get()
  find() {
    return this.db.companyProfile.upsert({ where: { id: "default" }, create: {}, update: {} });
  }

  @Put()
  async save(@Body() { banks, ...body }: CompanyDto, @Req() req: SessionRequest) {
    const data = { ...body, banks: banks.map(({ name, account, logo }) => ({ name, account, logo: logo ?? null })) };
    const [company] = await this.db.$transaction([
      this.db.companyProfile.upsert({ where: { id: "default" }, create: data, update: data }),
      this.db.activityLog.create({ data: { userId: req.user.id, action: "UPDATE", entity: "company" } }),
    ]);
    return company;
  }

  /** Multi-day prices and the overtime threshold. */
  @Put("rules")
  async saveRules(@Body() data: RentalRulesDto, @Req() req: SessionRequest) {
    const [company] = await this.db.$transaction([
      this.db.companyProfile.upsert({ where: { id: "default" }, create: { ...data }, update: { ...data } }),
      this.db.activityLog.create({ data: { userId: req.user.id, action: "UPDATE", entity: "rental_rules" } }),
    ]);
    return company;
  }

  @Get("logs")
  async logRetention() {
    return { days: await this.logs.days() };
  }

  /** How many rows a limit would delete, so the owner can be asked first. */
  @Get("logs/expired")
  async expiredLogs(@Query() { days }: ExpiredLogsQuery) {
    return { count: await this.logs.countExpired(days) };
  }

  @Put("logs")
  async saveLogRetention(@Body() { days }: LogRetentionDto, @Req() req: SessionRequest) {
    const data = { logRetentionDays: days };
    await this.db.$transaction([
      this.db.companyProfile.upsert({ where: { id: "default" }, create: data, update: data }),
      this.db.activityLog.create({ data: { userId: req.user.id, action: "UPDATE", entity: "log_retention" } }),
    ]);
    await this.logs.check();
    return { days };
  }
}
