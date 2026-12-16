import { Controller, ForbiddenException, Get, NotFoundException, Param, Query, Req, UseFilters } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { canAccess } from "../auth/permissions";
import type { SessionRequest } from "../auth/session.guard";
import { PrismaService } from "../prisma/prisma.service";
import { WorkflowErrors } from "../rentals/workflow";
import { AlertsService } from "./alerts.service";
import { KpiService, kpiResource } from "./kpi.service";

@Controller("workspace")
@UseFilters(WorkflowErrors)
export class WorkspaceController {
  constructor(private readonly db: PrismaService, private readonly kpis: KpiService, private readonly alertsService: AlertsService) {}

  @Get("search")
  async search(@Query("q") query: string | undefined, @Req() req: SessionRequest) {
    if (typeof query !== "string" || query.trim().length < 2 || query.length > 100) return [];
    const contains = { contains: query.trim(), mode: Prisma.QueryMode.insensitive };
    const mayRead = (resource: string) => canAccess(req.user, `/api/${resource}`, "GET");
    const queryLimit = { take: 6, orderBy: { id: "asc" as const } };
    const [projects, equipment, customers, invoices, quotations, contracts] = await Promise.all([
      mayRead("projects") ? this.db.project.findMany({ ...queryLimit,
        where: { OR: [{ code: contains }, { name: contains }, { customer: { name: contains } }] }, select: { id: true, code: true, name: true }, orderBy: { startDate: "desc" },
      }) : [],
      mayRead("equipment") ? this.db.equipment.findMany({ ...queryLimit,
        where: { OR: [{ sku: contains }, { name: contains }, { units: { some: { OR: [{ serialNumber: contains }, { qrCode: contains }] } } }] }, select: { id: true, sku: true, name: true },
      }) : [],
      mayRead("customers") ? this.db.customer.findMany({ ...queryLimit, where: { OR: [{ name: contains }, { contact: contains }, { phone: contains }] }, select: { id: true, name: true, phone: true } }) : [],
      mayRead("invoices") ? this.db.invoice.findMany({ ...queryLimit, where: { OR: [{ number: contains }, { customer: { name: contains } }] }, orderBy: { issueDate: "desc" }, select: { id: true, number: true, customer: { select: { name: true } } } }) : [],
      mayRead("rentals") ? this.db.quotation.findMany({ ...queryLimit, where: { OR: [{ number: contains }, { title: contains }] }, orderBy: { createdAt: "desc" }, select: { id: true, number: true, title: true } }) : [],
      mayRead("rentals") ? this.db.contract.findMany({ ...queryLimit, where: { OR: [{ number: contains }, { title: contains }] }, orderBy: { createdAt: "desc" }, select: { id: true, number: true, title: true } }) : [],
    ]);
    return [
      ...projects.map(row => ({ id: row.id, type: "projects", label: row.name, detail: row.code })),
      ...equipment.map(row => ({ id: row.id, type: "equipment", label: row.name, detail: row.sku })),
      ...customers.map(row => ({ id: row.id, type: "customers", label: row.name, detail: row.phone ?? undefined })),
      ...invoices.map(row => ({ id: row.id, type: "invoices", label: row.number, detail: row.customer.name })),
      ...quotations.map(row => ({ id: row.id, type: "quotations", label: row.number, detail: row.title })),
      ...contracts.map(row => ({ id: row.id, type: "contracts", label: row.number, detail: row.title })),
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
    return this.alertsService.list(req.user);
  }
}
