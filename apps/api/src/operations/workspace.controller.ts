import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Query, Req, UseFilters } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { Prisma } from "@prisma/client";
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { canAccess } from "../auth/permissions";
import { Public } from "../auth/public.decorator";
import type { SessionRequest } from "../auth/session.guard";
import { PrismaService } from "../prisma/prisma.service";
import { DateInput, paging, WorkflowErrors } from "../rentals/workflow";
import { KpiService, kpiResource } from "./kpi.service";
import { cleanName, dateRange } from "./operations.service";

class BookingRequestInput {
  @IsString() @MinLength(1) @MaxLength(160) name!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsOptional() @IsString() @MaxLength(50) phone?: string | null;
  @IsString() @MinLength(1) @MaxLength(2500) description!: string;
  @DateInput() startDate!: string;
  @DateInput() endDate!: string;
}

class BookingRequestStatus {
  @IsIn(["NEW", "CONTACTED", "CLOSED"]) status!: string;
}

@Controller("booking-requests")
@UseFilters(WorkflowErrors)
export class BookingRequestsController {
  constructor(private readonly db: PrismaService) {}

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 8 } })
  @Post("submit")
  async submit(@Body() body: BookingRequestInput) {
    const period = dateRange(body.startDate, body.endDate);
    if (period.endDate <= new Date()) throw new BadRequestException("กรุณาเลือกช่วงเวลาที่อยู่ในอนาคต");
    await this.db.bookingRequest.create({ data: {
      ...body, ...period, name: cleanName(body.name), description: cleanName(body.description),
    }, select: { id: true } });
    return { received: true };
  }

  @Get()
  list(@Query("page") page?: string) {
    const { take, skip } = paging(page, "50");
    return this.db.bookingRequest.findMany({ take, skip, orderBy: [{ createdAt: "desc" }, { id: "asc" }] });
  }

  @Patch(":id")
  status(@Param("id") id: string, @Body() body: BookingRequestStatus) {
    return this.db.bookingRequest.update({ where: { id }, data: body });
  }
}

@Controller("workspace")
@UseFilters(WorkflowErrors)
export class WorkspaceController {
  constructor(private readonly db: PrismaService, private readonly kpis: KpiService) {}

  @Get("search")
  async search(@Query("q") query: string | undefined, @Req() req: SessionRequest) {
    if (typeof query !== "string" || query.trim().length < 2 || query.length > 100) return [];
    const contains = { contains: query.trim(), mode: Prisma.QueryMode.insensitive };
    const mayRead = (resource: string) => canAccess(req.user, `/api/${resource}`, "GET");
    const queryLimit = { take: 6, orderBy: { id: "asc" as const } };
    const [projects, equipment, customers, invoices] = await Promise.all([
      mayRead("projects") ? this.db.project.findMany({ ...queryLimit,
        where: { OR: [{ code: contains }, { name: contains }] }, select: { id: true, code: true, name: true },
      }) : [],
      mayRead("equipment") ? this.db.equipment.findMany({ ...queryLimit,
        where: { OR: [{ sku: contains }, { name: contains }] }, select: { id: true, sku: true, name: true },
      }) : [],
      mayRead("customers") ? this.db.customer.findMany({ ...queryLimit, where: { name: contains }, select: { id: true, name: true } }) : [],
      mayRead("invoices") ? this.db.invoice.findMany({ ...queryLimit, where: { number: contains }, select: { id: true, number: true } }) : [],
    ]);
    return [
      ...projects.map(row => ({ id: row.id, type: "projects", label: row.name, detail: row.code })),
      ...equipment.map(row => ({ id: row.id, type: "equipment", label: row.name, detail: row.sku })),
      ...customers.map(row => ({ id: row.id, type: "customers", label: row.name })),
      ...invoices.map(row => ({ id: row.id, type: "invoices", label: row.number })),
    ];
  }

  /** Company name and logo for the sidebar; readable by every signed-in user. */
  @Get("brand")
  async brand() {
    const company = await this.db.companyProfile.findFirst({ select: { nameTh: true, nameEn: true, logo: true } });
    return { name: company?.nameTh || company?.nameEn || "", logo: company?.logo ?? null };
  }

  @Get("badges")
  badges(@Req() req: SessionRequest) {
    return this.kpis.badges(req.user);
  }

  @Get("kpis/:page")
  async pageKpis(@Param("page") page: string, @Req() req: SessionRequest) {
    const resource = kpiResource(page);
    if (!resource) throw new NotFoundException();
    if (!canAccess(req.user, `/api/${resource}`, "GET")) throw new ForbiddenException();
    return this.kpis.page(page, req.user);
  }

  @Get("alerts")
  alerts(@Req() req: SessionRequest) {
    const due = new Date(Date.now() + 7 * 86_400_000);
    return this.db.task.findMany({
      where: {
        OR: [{ assigneeId: req.user.id }, { assigneeId: null, createdById: req.user.id }],
        status: { not: "DONE" }, dueAt: { lte: due },
      },
      orderBy: [{ dueAt: "asc" }, { id: "asc" }], take: 10, select: { id: true, title: true, dueAt: true },
    });
  }
}
