import { BadRequestException, Body, ConflictException, Controller, Get, Post, Query, Req, UseFilters } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Prisma } from "@prisma/client";

import { StockMoveDto } from "./inventory.dto";
import { activeWarehouse, reservationMovePrefix, setTotalStock } from "../rentals/stock";
import { lockRow, paging, referenceId, required, WorkflowErrors } from "../rentals/workflow";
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
    if (data.reference?.startsWith(reservationMovePrefix)) throw new BadRequestException("Reference prefix is reserved for rental movements");
    if (qty === 0 || (data.type !== "ADJUST" && qty < 0)) throw new BadRequestException("Invalid movement quantity");
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "equipment", data.equipmentId);
      await activeWarehouse(tx, warehouseId);
      if (data.type === "TRANSFER") {
        if (!data.unitId || qty !== 1) throw new BadRequestException("Transfer requires one serialized unit");
        const unit = await tx.equipmentUnit.findFirstOrThrow({ where: { id: data.unitId, equipmentId: data.equipmentId } });
        if (unit.status !== "AVAILABLE" || unit.warehouseId === warehouseId) {
          throw new ConflictException("Unit must be available and move to a different warehouse");
        }
        await tx.equipmentUnit.update({ where: { id: unit.id }, data: { warehouseId } });
      } else {
        if (data.unitId) throw new BadRequestException("Manual IN, OUT and ADJUST apply to bulk stock");
        const equipment = await tx.equipment.findUniqueOrThrow({ where: { id: data.equipmentId } });
        const delta = data.type === "OUT" ? -qty : qty;
        const total = equipment.totalQty + delta;
        if (total > 2147483647) throw new BadRequestException("Stock quantity is too large");
        await setTotalStock(tx, data.equipmentId, total);
      }
      return tx.stockMove.create({ data: { ...data, warehouseId, qty, createdBy: req.user.id } });
    });
  }

  @Get("warehouses")
  async warehouses() {
    return this.prisma.warehouse.findMany({
      include: { _count: { select: { units: true } } },
      orderBy: { name: "asc" },
    });
  }
}