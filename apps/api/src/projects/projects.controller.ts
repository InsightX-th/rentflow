import {
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseFilters,
} from "@nestjs/common";
import type { Response } from "express";
import { checklistDocument } from "../documents/document-data";
import { PdfService } from "../rentals/pdf.service";
import { sendPdf } from "../rentals/send-pdf";
import { PrismaService } from "../prisma/prisma.service";
import { Prisma } from "@prisma/client";

import { ProjectDto } from "./project.dto";
import { activeReservations } from "../rentals/stock";
import { dates, lockRow, referenceId, required, WorkflowErrors, dayWindow, overlapping } from "../rentals/workflow";
import { canAccess } from "../auth/permissions";
import type { SessionRequest } from "../auth/session.guard";

const projectFields = ({ customer, manager, customerId, managerId, startDate, endDate, ...fields }: ProjectDto) => {
  return {
    ...fields, startDate, endDate,
    customerId: referenceId(customerId, customer, "customerId") ?? undefined,
    managerId: referenceId(managerId, manager, "managerId"),
  };
};

const mayRead = (req: SessionRequest, resource: "customers" | "invoices" | "rentals" | "team") => {
  return canAccess(req.user, `/api/${resource}`, "GET");
};

const protectBudget = (req: SessionRequest, budget: ProjectDto["budget"]) => {
  if (budget !== undefined && !mayRead(req, "invoices")) throw new ForbiddenException("บัญชีนี้ไม่มีสิทธิ์จัดการงบประมาณ");
};

const customerSummary = { select: { id: true, name: true } } satisfies Prisma.CustomerDefaultArgs;

@Controller("projects")
@UseFilters(WorkflowErrors)
export class ProjectsController {
  constructor(private readonly prisma: PrismaService, private readonly pdfService: PdfService) {}

  @Get("managers")
  managers() {
    return this.prisma.user.findMany({
      where: { isActive: true, role: { in: ["OWNER", "PROJECT_MANAGER"] } },
      select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }],
    });
  }

  @Get()
  async findAll(
    @Req() req: SessionRequest,
    @Query("page") page = "1",
    @Query("pageSize") pageSize = "20",
    @Query("search") search?: string,
    @Query("status") status?: string,
    @Query("managerId") managerId?: string,
    @Query("warehouseId") warehouseId?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
  ) {
    const where: Prisma.ProjectWhereInput = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { code: { contains: search, mode: "insensitive" } },
        { customer: { name: { contains: search, mode: "insensitive" } } },
      ];
    }
    if (status) where.status = status;
    if (managerId) where.managerId = managerId;
    Object.assign(where, overlapping(dayWindow(from, to)));
    if (warehouseId) {
      if (!canAccess(req.user, "/api/inventory", "GET")) throw new ForbiddenException();
      where.reservations = { some: { units: { some: { unit: { warehouseId } } } } };
    }

    const p = Math.min(10_000_000, Math.max(1, parseInt(page, 10) || 1));
    const ps = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20));

    const finance = mayRead(req, "invoices");
    const [items, total] = await this.prisma.$transaction([
      this.prisma.project.findMany({
        where,
        include: {
          customer: mayRead(req, "customers") ? true : customerSummary,
          manager: { select: { id: true, name: true } },
          _count: { select: { reservations: true, invoices: finance } },
        },
        orderBy: { startDate: "desc" },
        skip: (p - 1) * ps,
        take: ps,
      }),
      this.prisma.project.count({ where }),
    ]);

    return {
      items: items.map(({ budget, ...item }) => finance ? { ...item, budget } : item),
      total, page: p, pageSize: ps,
    };
  }

  @Get(":id/checklist/pdf")
  async checklist(@Param("id") id: string, @Req() req: SessionRequest, @Res() response: Response) {
    if (!mayRead(req, "rentals")) throw new ForbiddenException();
    const project = await this.prisma.project.findUniqueOrThrow({
      where: { id },
      include: {
        customer: true,
        reservations: { where: { status: { not: "CANCELLED" } }, include: { equipment: true, units: { include: { unit: true } } } },
      },
    });
    const company = await this.prisma.companyProfile.findFirst();
    // Contact details follow the same rule as the project page.
    const customer = mayRead(req, "customers") ? project.customer
      : { ...project.customer, address: null, province: null, phone: null, email: null, taxId: null };
    sendPdf(response, `checklist-${project.code}`, await this.pdfService.render(checklistDocument(company, { ...project, customer })));
  }

  @Get(":id")
  async findOne(@Param("id") id: string, @Req() req: SessionRequest) {
    const finance = mayRead(req, "invoices");
    const { budget, ...project } = await this.prisma.project.findUniqueOrThrow({
      where: { id },
      include: {
        customer: mayRead(req, "customers") ? true : customerSummary,
        manager: { select: { id: true, name: true } },
        reservations: { include: { equipment: true } },
        contracts: true,
        invoices: finance,
        quotations: true,
        assignments: { include: { user: { select: { id: true, name: true } } } },
      },
    });
    const visible = {
      ...project,
      ...(mayRead(req, "rentals") ? {} : { reservations: [], contracts: [], quotations: [] }),
      ...(mayRead(req, "team") ? {} : { assignments: [] }),
    };
    return finance ? { ...visible, budget } : visible;
  }

  @Post()
  async create(@Body() body: ProjectDto, @Req() req: SessionRequest) {
    protectBudget(req, body.budget);
    const data = projectFields(body);
    const { budget, ...project } = await this.prisma.project.create({
      data: {
        ...data,
        ...dates(required(data.startDate, "startDate"), required(data.endDate, "endDate")),
        code: required(data.code, "code"), name: required(data.name, "name"),
        customerId: required(data.customerId, "customerId"),
      },
    });
    return mayRead(req, "invoices") ? { ...project, budget } : project;
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() body: ProjectDto, @Req() req: SessionRequest) {
    protectBudget(req, body.budget);
    const data = projectFields(body);
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "projects", id);
      const current = await tx.project.findUniqueOrThrow({ where: { id } });
      const period = dates(data.startDate ?? current.startDate, data.endDate ?? current.endDate);
      const closed = ["CANCELLED", "COMPLETED"].includes(data.status ?? current.status);
      const conflicting = await tx.reservation.findFirst({
        where: {
          projectId: id, status: { in: activeReservations },
          ...(closed ? {} : { OR: [{ startDate: { lt: period.startDate } }, { endDate: { gt: period.endDate } }] }),
        },
      });
      if (conflicting) throw new ConflictException("Resolve conflicting reservations before changing the project");
      if (data.customerId && data.customerId !== current.customerId) {
        const [quotation, invoice] = await Promise.all([
          tx.quotation.findFirst({ where: { projectId: id }, select: { id: true } }),
          tx.invoice.findFirst({ where: { projectId: id }, select: { id: true } }),
        ]);
        if (quotation || invoice) throw new ConflictException("Project customer is used by a quotation or invoice");
      }
      const { budget, ...project } = await tx.project.update({ where: { id }, data: { ...data, ...period } });
      return mayRead(req, "invoices") ? { ...project, budget } : project;
    });
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @Req() req: SessionRequest) {
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "projects", id);
      const [quotation, invoice] = await Promise.all([
        tx.quotation.findFirst({ where: { projectId: id }, select: { id: true } }),
        tx.invoice.findFirst({ where: { projectId: id }, select: { id: true } }),
      ]);
      if (quotation || invoice) throw new ConflictException("Project is linked to a quotation or invoice");
      const { budget, ...project } = await tx.project.delete({ where: { id } });
      return mayRead(req, "invoices") ? { ...project, budget } : project;
    });
  }
}
