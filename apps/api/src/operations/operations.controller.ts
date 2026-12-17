import {
  BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get,
  Param, Patch, Post, Query, Req, UseFilters,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { canAccess } from "../auth/permissions";
import type { SessionRequest } from "../auth/session.guard";
import { PrismaService } from "../prisma/prisma.service";
import { dayWindow, lockRow, overlapping, paging, WorkflowErrors } from "../rentals/workflow";
import {
  ClockInput, CrewInput, InspectionInput, MaintenanceInput, SubrentalInput, SupplierInput, TaskInput, TripInput,
  RegisterUnitInput, UnitCodesInput, GenerateCodesInput, VehicleInput,
} from "./operations.dto";
import { assetSummary, cleanName, dateRange, OperationsService, personSummary, projectSummary, unitFields } from "./operations.service";

const managesTasks = (req: SessionRequest) => {
  return ["OWNER", "PROJECT_MANAGER"].includes(req.user.role);
};

const seesCosts = (req: SessionRequest, resource: "team" | "transport") =>
  canAccess(req.user, `/api/${resource}`, "POST") || canAccess(req.user, "/api/invoices", "GET");

@Controller("tasks")
@UseFilters(WorkflowErrors)
export class TasksController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  list(@Req() req: SessionRequest, @Query("page") page?: string, @Query("from") from?: string, @Query("to") to?: string,
    @Query("projectId") projectId?: string, @Query("pageSize") pageSize = "50") {
    const { take, skip } = paging(page, pageSize);
    const where = managesTasks(req) ? {} : { OR: [{ createdById: req.user.id }, { assigneeId: req.user.id }] };
    return this.db.task.findMany({
      where: { ...where, projectId, dueAt: dayWindow(from, to) }, take, skip, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      include: { assignee: { select: personSummary }, createdBy: { select: personSummary }, project: { select: projectSummary } },
    });
  }

  @Get("assignees")
  assignees(@Req() req: SessionRequest) {
    if (!managesTasks(req)) return [];
    return this.db.user.findMany({ where: { isActive: true }, select: personSummary, orderBy: { name: "asc" } });
  }

  private async checkProject(id: string | null | undefined) {
    if (id) await this.db.project.findUniqueOrThrow({ where: { id }, select: { id: true } });
  }

  @Post()
  async create(@Body() body: TaskInput, @Req() req: SessionRequest) {
    await this.checkProject(body.projectId);
    if (body.assigneeId && body.assigneeId !== req.user.id && !managesTasks(req)) throw new ForbiddenException();
    if (body.assigneeId) await this.db.user.findFirstOrThrow({ where: { id: body.assigneeId, isActive: true }, select: { id: true } });
    return this.db.task.create({
      data: { ...body, title: cleanName(body.title), dueAt: body.dueAt ? new Date(body.dueAt) : null, createdById: req.user.id },
    });
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() body: TaskInput, @Req() req: SessionRequest) {
    await this.checkProject(body.projectId);
    if (!managesTasks(req)) {
      const current = await this.db.task.findFirstOrThrow({
        where: { id, OR: [{ createdById: req.user.id }, { assigneeId: req.user.id }] },
      });
      if (current.createdById !== req.user.id) {
        return this.db.task.update({
          where: { id, assigneeId: req.user.id }, data: { status: body.status },
        });
      }
      if (body.assigneeId && body.assigneeId !== req.user.id) throw new ForbiddenException();
    }
    if (body.assigneeId) await this.db.user.findFirstOrThrow({ where: { id: body.assigneeId, isActive: true }, select: { id: true } });
    return this.db.task.update({
      where: { id, createdById: managesTasks(req) ? undefined : req.user.id },
      data: { ...body, title: cleanName(body.title), dueAt: body.dueAt ? new Date(body.dueAt) : null },
    });
  }

  @Delete(":id")
  remove(@Param("id") id: string, @Req() req: SessionRequest) {
    return this.db.task.delete({ where: { id, createdById: managesTasks(req) ? undefined : req.user.id } });
  }
}

@Controller("suppliers")
@UseFilters(WorkflowErrors)
export class SuppliersController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  list(@Query("page") page?: string) {
    const { take, skip } = paging(page, "50");
    return this.db.supplier.findMany({ take, skip, orderBy: [{ name: "asc" }, { id: "asc" }] });
  }

  @Post()
  create(@Body() body: SupplierInput) {
    return this.db.supplier.create({ data: { ...body, name: cleanName(body.name) } });
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() body: SupplierInput) {
    return this.db.supplier.update({ where: { id }, data: { ...body, name: cleanName(body.name) } });
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.db.$transaction(async (tx) => {
      const relations = await tx.supplier.findUniqueOrThrow({
        where: { id }, select: { _count: { select: { equipment: true, subrentals: true } } },
      });
      if (relations._count.equipment || relations._count.subrentals) throw new ConflictException("ซัพพลายเออร์มีรายการที่ใช้งานอยู่");
      return tx.supplier.delete({ where: { id } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}

@Controller("subrentals")
@UseFilters(WorkflowErrors)
export class SubrentalsController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  list(@Query("page") page?: string, @Query("from") from?: string, @Query("to") to?: string,
    @Query("projectId") projectId?: string, @Query("pageSize") pageSize = "50") {
    const { take, skip } = paging(page, pageSize);
    return this.db.subrental.findMany({
      where: { projectId, ...overlapping(dayWindow(from, to)) },
      take, skip, orderBy: [{ startDate: "desc" }, { id: "asc" }],
      include: { supplier: { select: { id: true, name: true } } },
    });
  }

  private async fields(body: SubrentalInput) {
    if (body.projectId) await this.db.project.findUniqueOrThrow({ where: { id: body.projectId }, select: { id: true } });
    return { ...body, equipmentName: cleanName(body.equipmentName), ...dateRange(body.startDate, body.endDate) };
  }

  @Post()
  async create(@Body() body: SubrentalInput) {
    return this.db.subrental.create({ data: await this.fields(body) });
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() body: SubrentalInput) {
    return this.db.subrental.update({ where: { id }, data: await this.fields(body) });
  }
}

@Controller("maintenance")
@UseFilters(WorkflowErrors)
export class MaintenanceController {
  constructor(private readonly db: PrismaService, private readonly operations: OperationsService) {}

  @Get()
  list(@Query("page") page?: string, @Query("from") from?: string, @Query("to") to?: string) {
    const { take, skip } = paging(page, "50");
    return this.db.maintenanceLog.findMany({
      where: { createdAt: dayWindow(from, to) },
      take, skip, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      include: { equipment: { select: assetSummary }, unit: { select: { id: true, serialNumber: true } } },
    });
  }

  @Post()
  create(@Body() body: MaintenanceInput, @Req() req: SessionRequest) {
    return this.operations.saveMaintenance(body, req.user.id);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() body: MaintenanceInput, @Req() req: SessionRequest) {
    return this.operations.saveMaintenance(body, req.user.id, id);
  }
}

@Controller("inspections")
@UseFilters(WorkflowErrors)
export class InspectionsController {
  constructor(private readonly db: PrismaService, private readonly operations: OperationsService) {}

  @Get()
  list(@Query("page") page?: string, @Query("from") from?: string, @Query("to") to?: string) {
    const { take, skip } = paging(page, "50");
    return this.db.inspection.findMany({
      where: { createdAt: dayWindow(from, to) },
      take, skip, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      include: { equipment: { select: assetSummary } },
    });
  }

  @Post()
  create(@Body() body: InspectionInput, @Req() req: SessionRequest) {
    return this.db.$transaction(async (tx) => {
      await this.operations.checkEquipment(tx, body.equipmentId, body.unitId);
      return tx.inspection.create({ data: { ...body, inspectedBy: req.user.id } });
    });
  }
}

@Controller("team")
@UseFilters(WorkflowErrors)
export class CrewController {
  constructor(private readonly db: PrismaService, private readonly operations: OperationsService) {}

  @Get()
  async list(@Req() req: SessionRequest, @Query("page") page?: string, @Query("from") from?: string, @Query("to") to?: string,
    @Query("projectId") projectId?: string, @Query("pageSize") pageSize = "50") {
    const { take, skip } = paging(page, pageSize);
    const rows = await this.db.assignment.findMany({
      where: { projectId, ...overlapping(dayWindow(from, to)) },
      take, skip, orderBy: [{ startDate: "desc" }, { id: "asc" }],
      include: { user: { select: personSummary }, project: { select: projectSummary } },
    });
    // Everyone sees the schedule; pay is only for whoever plans the crew or handles the money.
    return seesCosts(req, "team") ? rows : rows.map((row) => ({ ...row, dailyRate: undefined }));
  }

  @Get("members")
  members(@Req() req: SessionRequest) {
    if (!canAccess(req.user, "/api/team", "POST")) throw new ForbiddenException();
    return this.db.user.findMany({ where: { isActive: true }, select: personSummary, orderBy: { name: "asc" } });
  }

  @Post()
  create(@Body() body: CrewInput) {
    return this.operations.saveCrew(body);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() body: CrewInput) {
    return this.operations.saveCrew(body, id);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.db.assignment.delete({ where: { id } });
  }
}

@Controller("transport")
@UseFilters(WorkflowErrors)
export class TransportController {
  constructor(private readonly db: PrismaService, private readonly operations: OperationsService) {}

  @Get()
  async list(@Req() req: SessionRequest, @Query("page") page?: string, @Query("from") from?: string, @Query("to") to?: string,
    @Query("projectId") projectId?: string, @Query("pageSize") pageSize = "50") {
    const { take, skip } = paging(page, pageSize);
    const trips = await this.db.transportTrip.findMany({
      where: { projectId, scheduledAt: dayWindow(from, to) },
      take, skip, orderBy: [{ scheduledAt: "desc" }, { id: "asc" }],
      include: { vehicle: { select: { id: true, plate: true, name: true } } },
    });
    const projects = await this.db.project.findMany({
      where: { id: { in: trips.flatMap((trip) => trip.projectId ?? []) } }, select: projectSummary,
    });
    const named = trips.map((trip) => ({ ...trip, project: projects.find((row) => row.id === trip.projectId) ?? null }));
    return seesCosts(req, "transport") ? named : named.map((trip) => ({ ...trip, cost: undefined }));
  }

  @Get("vehicles")
  vehicles() {
    return this.db.vehicle.findMany({
      where: { isActive: true }, orderBy: { name: "asc" },
      select: { id: true, plate: true, name: true, type: true, capacity: true },
    });
  }

  @Post("vehicles")
  createVehicle(@Body() body: VehicleInput) {
    return this.db.vehicle.create({ data: { ...body, name: cleanName(body.name), plate: cleanName(body.plate) } });
  }

  @Patch("vehicles/:id")
  updateVehicle(@Param("id") id: string, @Body() body: VehicleInput) {
    return this.db.vehicle.update({ where: { id }, data: { ...body, name: cleanName(body.name), plate: cleanName(body.plate) } });
  }

  @Post()
  async create(@Body() body: TripInput) {
    return this.db.transportTrip.create({ data: await this.operations.tripData(body) });
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() body: TripInput) {
    return this.db.transportTrip.update({ where: { id }, data: await this.operations.tripData(body) });
  }
}

@Controller("time")
@UseFilters(WorkflowErrors)
export class TimeController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  list(@Req() req: SessionRequest, @Query("page") page?: string, @Query("from") from?: string, @Query("to") to?: string) {
    const { take, skip } = paging(page, "50");
    const where = ["OWNER", "PROJECT_MANAGER", "FINANCE"].includes(req.user.role) ? {} : { userId: req.user.id };
    return this.db.timeLog.findMany({
      where: { ...where, clockIn: dayWindow(from, to) }, take, skip, orderBy: [{ clockIn: "desc" }, { id: "asc" }],
      include: { user: { select: personSummary }, project: { select: projectSummary } },
    });
  }

  @Get("active")
  active(@Req() req: SessionRequest) {
    return this.db.timeLog.findFirst({ where: { userId: req.user.id, clockOut: null } });
  }

  @Post("clock-in")
  clockIn(@Body() body: ClockInput, @Req() req: SessionRequest) {
    return this.db.$transaction(async (tx) => {
      await lockRow(tx, "users", req.user.id);
      const open = await tx.timeLog.findFirst({ where: { userId: req.user.id, clockOut: null }, select: { id: true } });
      if (open) throw new ConflictException("คุณลงเวลาเข้างานไว้แล้ว");
      return tx.timeLog.create({ data: { ...body, userId: req.user.id, clockIn: new Date() } });
    });
  }

  @Post("clock-out")
  clockOut(@Req() req: SessionRequest) {
    return this.db.$transaction(async (tx) => {
      await lockRow(tx, "users", req.user.id);
      const open = await tx.timeLog.findFirst({ where: { userId: req.user.id, clockOut: null }, select: { id: true } });
      if (!open) throw new ConflictException("ยังไม่มีการลงเวลาเข้างาน");
      return tx.timeLog.update({ where: { id: open.id, userId: req.user.id }, data: { clockOut: new Date() } });
    });
  }
}

@Controller("activity")
@UseFilters(WorkflowErrors)
export class ActivityController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  list(@Query("page") page?: string, @Query("from") from?: string, @Query("to") to?: string) {
    const { take, skip } = paging(page, "50");
    return this.db.activityLog.findMany({
      where: { createdAt: dayWindow(from, to) },
      take, skip, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: { id: true, action: true, entity: true, entityId: true, createdAt: true, user: { select: personSummary } },
    });
  }
}

@Controller("inventory/units")
@UseFilters(WorkflowErrors)
export class InventoryUnitsController {
  constructor(private readonly db: PrismaService, private readonly operations: OperationsService) {}

  @Get()
  async list(
    @Query("page") page?: string,
    @Query("code") code?: string,
    @Query("mode") mode?: string,
    @Query("equipmentId") equipmentId?: string,
    @Query("warehouseId") warehouseId?: string,
  ) {
    const { take, skip } = paging(page, "50");
    if (code !== undefined && (typeof code !== "string" || !code.trim() || code.length > 160)) {
      throw new BadRequestException("กรุณากรอกรหัสอุปกรณ์ที่ถูกต้อง");
    }
    const tag = code?.trim();
    const match = tag ? (mode === "rfid" ? { rfidTag: tag } : { OR: [{ serialNumber: tag }, { qrCode: tag }] }) : {};
    return this.db.equipmentUnit.findMany({
      where: { equipmentId, warehouseId, ...match }, take, skip, orderBy: { serialNumber: "asc" }, select: unitFields,
    });
  }

  /** Everything the label sheet needs, unpaged. */
  @Get("labels")
  labels(@Query("equipmentId") equipmentId?: string) {
    // ponytail: capped at 2,000 labels (84 A4 sheets); page this if a warehouse outgrows it.
    return this.db.equipmentUnit.findMany({
      where: { equipmentId }, take: 2000, orderBy: [{ equipment: { sku: "asc" } }, { serialNumber: "asc" }],
      select: { ...unitFields, equipment: { select: { id: true, name: true, sku: true, category: true, categoryRef: { select: { name: true } } } } },
    });
  }

  @Post("generate-codes")
  generateCodes(@Body() body: GenerateCodesInput) {
    return this.operations.generateCodes(body.equipmentId);
  }

  @Post()
  register(@Body() body: RegisterUnitInput) {
    return this.operations.registerUnit(body);
  }

  @Patch(":id")
  codes(@Param("id") id: string, @Body() body: UnitCodesInput) {
    if (Object.keys(body).length === 0) throw new BadRequestException("กรุณาระบุข้อมูลอุปกรณ์ที่ต้องแก้ไข");
    const clean = (value: string | null | undefined) => typeof value === "string" ? cleanName(value) : value;
    const { qrCode, rfidTag, conditionPercent } = body;
    return this.operations.setUnitCodes(id, { qrCode: clean(qrCode), rfidTag: clean(rfidTag), conditionPercent });
  }
}
