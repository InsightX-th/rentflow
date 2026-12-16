import { BadRequestException, Body, ConflictException, Controller, Get, Param, Patch, Post, Query, Req, UseFilters } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Prisma } from "@prisma/client";

import { StockMoveDto, WarehouseDto, WarehouseStageDto, warehouseStages } from "./inventory.dto";
import { activeWarehouse, reservationMovePrefix, setTotalStock } from "../rentals/stock";
import { advanceProject, lockRow, paging, referenceId, required, WorkflowErrors } from "../rentals/workflow";
import type { SessionRequest } from "../auth/session.guard";

const catalogFields = { id: true, name: true, sku: true, category: true } satisfies Prisma.EquipmentSelect;
type StockGroup = {
  equipment: Prisma.EquipmentGetPayload<{ select: typeof catalogFields }>;
  total: number;
  byStatus: Record<string, number>;
};

@Controller("inventory")
@UseFilters(WorkflowErrors)
export class InventoryController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("stock")
  async stock(@Query("warehouseId") warehouseId?: string) {
    const where: Prisma.EquipmentUnitWhereInput = {};
    if (warehouseId) where.warehouseId = warehouseId;

    const [units, catalog] = await this.prisma.$transaction(async (tx) => Promise.all([
      tx.equipmentUnit.findMany({
        where,
        include: { equipment: { select: catalogFields } },
        orderBy: { serialNumber: "asc" },
      }),
      warehouseId ? [] : tx.equipment.findMany({
        select: { ...catalogFields, totalQty: true, availableQty: true, status: true },
        orderBy: { name: "asc" },
      }),
    ]), { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    const grouped = new Map<string, StockGroup>();
    for (const unit of units) {
      const group = grouped.get(unit.equipmentId) ?? { equipment: unit.equipment, total: 0, byStatus: {} };
      group.total++;
      group.byStatus[unit.status] = (group.byStatus[unit.status] ?? 0) + 1;
      grouped.set(unit.equipmentId, group);
    }
    for (const { totalQty, availableQty, status, ...equipment } of catalog) {
      const group = grouped.get(equipment.id) ?? { equipment, total: 0, byStatus: {} };
      const bulk = Math.max(0, totalQty - group.total);
      const availableBulk = Math.min(bulk, Math.max(0, availableQty - (group.byStatus.AVAILABLE ?? 0) - (group.byStatus.RESERVED ?? 0)));
      if (bulk) {
        const bulkStatus = ["MAINTENANCE", "RETIRED"].includes(status) ? status : "AVAILABLE";
        group.byStatus[bulkStatus] = (group.byStatus[bulkStatus] ?? 0) + availableBulk;
        group.byStatus.OUT = (group.byStatus.OUT ?? 0) + bulk - availableBulk;
        group.total += bulk;
      }
      grouped.set(equipment.id, group);
    }
    const items = Array.from(grouped.values());
    return { items, totalUnits: items.reduce((total, item) => total + item.total, 0) };
  }

  @Get("moves")
  async moves(
    @Query("page") page = "1",
    @Query("pageSize") pageSize = "50",
  ) {
    const { skip, take, ...pagination } = paging(page, pageSize);

    const [items, total] = await this.prisma.$transaction([
      this.prisma.stockMove.findMany({
        include: {
          warehouse: { select: { name: true, code: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      this.prisma.stockMove.count(),
    ]);

    return { items, total, ...pagination };
  }

  @Post("moves")
  async createMove(@Body() body: StockMoveDto, @Req() req: SessionRequest) {
    const { warehouse, warehouseId: submittedId, qty = 1, ...data } = body;
    const warehouseId = required(referenceId(submittedId, warehouse, "warehouseId"), "warehouseId");
    if (data.reference?.startsWith(reservationMovePrefix)) throw new BadRequestException("เลขอ้างอิงนี้สงวนไว้ให้ระบบเช่า");
    if (qty === 0 || (data.type !== "ADJUST" && qty < 0)) throw new BadRequestException("จำนวนที่เคลื่อนไหวไม่ถูกต้อง");
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "equipment", data.equipmentId);
      await activeWarehouse(tx, warehouseId);
      if (data.type === "TRANSFER") {
        if (!data.unitId || qty !== 1) throw new BadRequestException("การโอนย้ายต้องเลือกเครื่องที่ลงทะเบียนทีละชิ้น");
        const unit = await tx.equipmentUnit.findFirstOrThrow({ where: { id: data.unitId, equipmentId: data.equipmentId } });
        if (unit.status !== "AVAILABLE" || unit.warehouseId === warehouseId) {
          throw new ConflictException("เครื่องต้องพร้อมใช้และย้ายไปคนละคลัง");
        }
        await tx.equipmentUnit.update({ where: { id: unit.id }, data: { warehouseId } });
      } else {
        if (data.unitId) throw new BadRequestException("รับเข้า จ่ายออก และปรับยอด ใช้กับของที่ไม่ได้ลงทะเบียนรายชิ้น");
        const equipment = await tx.equipment.findUniqueOrThrow({ where: { id: data.equipmentId } });
        const delta = data.type === "OUT" ? -qty : qty;
        const total = equipment.totalQty + delta;
        if (total > 2147483647) throw new BadRequestException("จำนวนสต็อกมากเกินไป");
        await setTotalStock(tx, data.equipmentId, total);
      }
      return tx.stockMove.create({ data: { ...data, warehouseId, qty, createdBy: req.user.id } });
    });
  }

  /** Projects that need warehouse work: starting within 14 days, still out, or returned within 7 days. */
  @Get("board")
  async board() {
    const now = Date.now();
    const projects = await this.prisma.project.findMany({
      where: {
        status: { notIn: ["INQUIRY", "DRAFT", "QUOTED", "CANCELLED"] }, reservations: { some: { status: { not: "CANCELLED" } } },
        OR: [
          { startDate: { lte: new Date(now + 14 * 86_400_000) }, endDate: { gte: new Date(now - 7 * 86_400_000) } },
          { reservations: { some: { status: "OUT" } } },
        ],
      },
      orderBy: [{ startDate: "asc" }, { id: "asc" }],
      select: {
        id: true, code: true, name: true, status: true, startDate: true, endDate: true, warehouseStage: true,
        customer: { select: { name: true } },
        reservations: { where: { status: { not: "CANCELLED" } }, select: { qty: true, status: true } },
      },
    });
    const sum = (rows: { qty: number }[]) => rows.reduce((total, row) => total + row.qty, 0);
    return projects.map(({ reservations, ...project }) => ({
      ...project, total: sum(reservations),
      checkedOut: sum(reservations.filter((row) => row.status !== "RESERVED")),
      returned: sum(reservations.filter((row) => row.status === "RETURNED")),
    }));
  }

  @Patch("board/:projectId")
  moveStage(@Param("projectId") id: string, @Body() { stage }: WarehouseStageDto) {
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "projects", id);
      const reservations = await tx.reservation.findMany({
        where: { projectId: id, status: { not: "CANCELLED" } }, select: { status: true },
      });
      const position = warehouseStages.indexOf(stage);
      // The board may not claim equipment moved when checkout or return was never recorded.
      if (position >= warehouseStages.indexOf("OUT") && reservations.some((row) => row.status === "RESERVED")) {
        throw new ConflictException("ต้องเบิกอุปกรณ์ออกให้ครบก่อนเลื่อนไปขั้นนี้");
      }
      if (position >= warehouseStages.indexOf("RETURNED") && reservations.some((row) => row.status === "OUT")) {
        throw new ConflictException("ต้องรับคืนอุปกรณ์ให้ครบก่อนเลื่อนไปขั้นนี้");
      }
      if (position < warehouseStages.indexOf("OUT") && reservations.some((row) => row.status !== "RESERVED")) {
        throw new ConflictException("งานนี้เบิกอุปกรณ์ออกแล้ว ย้อนกลับขั้นเตรียมของไม่ได้");
      }
      if (position > 0 && position < warehouseStages.indexOf("OUT")) await advanceProject(tx, id, "PREPARING");
      return tx.project.update({ where: { id }, data: { warehouseStage: stage }, select: { id: true, warehouseStage: true } });
    });
  }

  @Get("warehouses")
  async warehouses() {
    return this.prisma.warehouse.findMany({
      include: { _count: { select: { units: true } } },
      orderBy: { name: "asc" },
    });
  }

  @Post("warehouses")
  addWarehouse(@Body() body: WarehouseDto) {
    return this.prisma.warehouse.create({ data: body });
  }

  @Patch("warehouses/:id")
  async updateWarehouse(@Param("id") id: string, @Body() body: WarehouseDto) {
    if (!body.isActive && await this.prisma.equipmentUnit.count({ where: { warehouseId: id, status: { not: "RETIRED" } } })) {
      throw new ConflictException("คลังนี้ยังมีอุปกรณ์อยู่ ย้ายออกก่อนปิดใช้งาน");
    }
    return this.prisma.warehouse.update({ where: { id }, data: body });
  }
}
