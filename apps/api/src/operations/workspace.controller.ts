import { Controller, ForbiddenException, Get, NotFoundException, Param, Query, Req, UseFilters } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { canAccess } from "../auth/permissions";
import type { SessionRequest } from "../auth/session.guard";
import { PrismaService } from "../prisma/prisma.service";
import { WorkflowErrors } from "../rentals/workflow";
import { KpiService, kpiResource } from "./kpi.service";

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
