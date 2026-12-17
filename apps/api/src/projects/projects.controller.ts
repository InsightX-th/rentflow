import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Put,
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

import { milestoneKeys, MilestonesDto, ProjectDto } from "./project.dto";
import { projectPricing } from "./pricing";
import { activeReservations, equipmentStock, peakBooked } from "../rentals/stock";
import { dates, lockRow, paging, referenceId, required, WorkflowErrors, dayWindow, overlapping } from "../rentals/workflow";
import { canAccess } from "../auth/permissions";
import type { SessionRequest } from "../auth/session.guard";

const projectFields = ({ customer, manager, customerId, managerId, startDate, endDate, ...fields }: ProjectDto) => {
  return {
    ...fields, startDate, endDate,
    customerId: referenceId(customerId, customer, "customerId") ?? undefined,
    managerId: referenceId(managerId, manager, "managerId"),
  };
};

const mayRead = (req: SessionRequest, resource: "customers" | "invoices" | "rentals" | "team" | "transport" | "tasks" | "equipment") => {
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
        reservations: { include: { equipment: true }, orderBy: [{ startDate: "asc" }, { id: "asc" }] },
        contracts: true,
        invoices: finance,
        quotations: true,
        // No daily rate: pay is only shown to roles that manage the crew or the finances.
        assignments: { select: { id: true, role: true, status: true, startDate: true, endDate: true, user: { select: { id: true, name: true } } }, orderBy: { startDate: "asc" } },
      },
    });
    const trips = mayRead(req, "transport") ? await this.prisma.transportTrip.findMany({
      where: { projectId: id }, orderBy: { scheduledAt: "asc" },
      select: { id: true, type: true, scheduledAt: true, from: true, to: true, status: true, vehicle: { select: { plate: true, name: true } } },
    }) : [];
    const visible = {
      ...project, trips,
      ...(mayRead(req, "rentals") ? {} : { reservations: [], contracts: [], quotations: [] }),
      ...(mayRead(req, "team") ? {} : { assignments: [] }),
    };
    return finance ? { ...visible, budget } : visible;
  }

  /** List prices of everything booked for the project, by the company's multi-day rules. */
  @Get(":id/pricing")
  pricing(@Param("id") id: string, @Req() req: SessionRequest) {
    if (!mayRead(req, "rentals")) throw new ForbiddenException();
    return projectPricing(this.prisma, id);
  }

  /** Equipment to pick from, with what is free for this project's dates. */
  @Get(":id/equipment")
  async equipment(
    @Param("id") id: string, @Req() req: SessionRequest, @Query("search") search?: string, @Query("category") category?: string, @Query("page") page?: string,
  ) {
    if (!mayRead(req, "rentals") || !mayRead(req, "equipment")) throw new ForbiddenException();
    const project = await this.prisma.project.findUniqueOrThrow({ where: { id }, select: { startDate: true, endDate: true } });
    const { skip, take, ...pagination } = paging(page, "10");
    const contains = { contains: search, mode: Prisma.QueryMode.insensitive };
    const where: Prisma.EquipmentWhereInput = {
      status: { notIn: ["MAINTENANCE", "RETIRED"] }, category: category || undefined,
      ...(search ? { OR: [{ name: contains }, { sku: contains }, { brand: contains }] } : {}),
    };
    const [found, total] = await Promise.all([
      this.prisma.equipment.findMany({ where, skip, take, orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, sku: true, name: true, dailyRate: true, promoRate: true, rateType: true, conditionPercent: true } }),
      this.prisma.equipment.count({ where }),
    ]);
    const items = await Promise.all(found.map(async (item) => {
      const { equipment, unavailableUnits, active } = await equipmentStock(this.prisma, item.id);
      return {
        ...item, total: equipment.totalQty,
        free: Math.max(0, equipment.totalQty - unavailableUnits - peakBooked(active, project.startDate, project.endDate)),
      };
    }));
    return { items, total, ...pagination };
  }

  @Get(":id/activity")
  async activity(@Param("id") id: string, @Req() req: SessionRequest) {
    const linked = { where: { projectId: id }, select: { id: true } };
    await this.prisma.project.findUniqueOrThrow({ where: { id }, select: { id: true } });
    const related = await Promise.all([
      [{ id }],
      mayRead(req, "rentals") ? this.prisma.reservation.findMany(linked) : [],
      mayRead(req, "rentals") ? this.prisma.quotation.findMany(linked) : [],
      mayRead(req, "rentals") ? this.prisma.contract.findMany(linked) : [],
      mayRead(req, "invoices") ? this.prisma.invoice.findMany(linked) : [],
      mayRead(req, "invoices") ? this.prisma.expense.findMany(linked) : [],
      mayRead(req, "team") ? this.prisma.assignment.findMany(linked) : [],
      mayRead(req, "transport") ? this.prisma.transportTrip.findMany(linked) : [],
      mayRead(req, "tasks") ? this.prisma.task.findMany(linked) : [],
    ]);
    return this.prisma.activityLog.findMany({
      where: { entityId: { in: related.flat().map((row) => row.id) } }, take: 100, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: { id: true, action: true, entity: true, createdAt: true, user: { select: { id: true, name: true } } },
    });
  }

  @Put(":id/milestones")
  async milestones(@Param("id") id: string, @Body() body: MilestonesDto) {
    const planned = milestoneKeys.flatMap((key) => body[key] ? [{ key, at: new Date(body[key]) }] : []);
    if (planned.some(({ at }, index) => index > 0 && at < planned[index - 1].at)) {
      throw new BadRequestException("ลำดับเวลาไม่ถูกต้อง แต่ละขั้นต้องไม่อยู่ก่อนขั้นก่อนหน้า");
    }
    return this.prisma.project.update({
      where: { id }, data: { milestones: Object.fromEntries(planned.map(({ key, at }) => [key, at.toISOString()])) },
      select: { id: true, milestones: true },
    });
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
      if (conflicting) throw new ConflictException("มีการจองที่ขัดกับการแก้ไขนี้ กรุณาจัดการการจองก่อน");
      if (data.customerId && data.customerId !== current.customerId) {
        const [quotation, invoice] = await Promise.all([
          tx.quotation.findFirst({ where: { projectId: id }, select: { id: true } }),
          tx.invoice.findFirst({ where: { projectId: id }, select: { id: true } }),
        ]);
        if (quotation || invoice) throw new ConflictException("เปลี่ยนลูกค้าไม่ได้ มีใบเสนอราคาหรือใบแจ้งหนี้อยู่แล้ว");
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
      if (quotation || invoice) throw new ConflictException("ลบไม่ได้ โปรเจกต์มีใบเสนอราคาหรือใบแจ้งหนี้อยู่");
      const { budget, ...project } = await tx.project.delete({ where: { id } });
      return mayRead(req, "invoices") ? { ...project, budget } : project;
    });
  }
}
