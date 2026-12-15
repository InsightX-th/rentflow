import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseFilters,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Prisma } from "@prisma/client";

import { canAccess, isRole } from "../auth/permissions";
import type { SessionRequest } from "../auth/session.guard";
import { EquipmentDto } from "./equipment.dto";
import { activeReservations, setTotalStock } from "../rentals/stock";
import { lockRow, prismaJson, referenceId, required, WorkflowErrors } from "../rentals/workflow";

const equipmentFields = ({ supplier, supplierId, categoryRef, categoryId, spec, totalQty, availableQty, ...fields }: EquipmentDto) => {
  return {
    ...fields, totalQty, availableQty,
    supplierId: referenceId(supplierId, supplier, "supplierId"),
    categoryId: referenceId(categoryId, categoryRef, "categoryId"),
    spec: prismaJson(spec),
  };
};

const supplierProjection = (req: SessionRequest): boolean | Prisma.SupplierDefaultArgs => {
  return isRole(req.user.role) && canAccess(req.user.role, "/api/suppliers", "GET")
    ? true : { select: { id: true, name: true } };
};

@Controller("equipment")
@UseFilters(WorkflowErrors)
export class EquipmentController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async findAll(
    @Req() req: SessionRequest,
    @Query("page") page = "1",
    @Query("pageSize") pageSize = "20",
    @Query("search") search?: string,
    @Query("category") category?: string,
    @Query("status") status?: string,
  ) {
    const where: Prisma.EquipmentWhereInput = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { sku: { contains: search, mode: "insensitive" } },
        { brand: { contains: search, mode: "insensitive" } },
        { model: { contains: search, mode: "insensitive" } },
      ];
    }
    if (category) where.category = category;
    if (status) where.status = status;

    const p = Math.min(10_000_000, Math.max(1, parseInt(page, 10) || 1));
    const ps = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20));

    const [items, total] = await this.prisma.$transaction([
      this.prisma.equipment.findMany({
        where,
        include: { supplier: supplierProjection(req), categoryRef: true },
        orderBy: { name: "asc" },
        skip: (p - 1) * ps,
        take: ps,
      }),
      this.prisma.equipment.count({ where }),
    ]);

    return { items, total, page: p, pageSize: ps };
  }

  @Get(":id")
  async findOne(@Param("id") id: string, @Req() req: SessionRequest) {
    const inventory = isRole(req.user.role) && canAccess(req.user.role, "/api/inventory", "GET");
    return this.prisma.equipment.findUnique({
      where: { id },
      include: {
        supplier: supplierProjection(req),
        categoryRef: true,
        units: inventory ? { include: { warehouse: { select: { id: true, name: true } } } } : false,
        maintenanceLogs: inventory ? { orderBy: { createdAt: "desc" }, take: 10 } : false,
      },
    });
  }

  @Post()
  async create(@Body() body: EquipmentDto) {
    const { totalQty = 0, availableQty = totalQty, ...data } = equipmentFields(body);
    if (availableQty !== totalQty) throw new BadRequestException("Initial availableQty must equal totalQty");
    return this.prisma.equipment.create({
      data: {
        ...data, totalQty, availableQty,
        sku: required(data.sku, "sku"), name: required(data.name, "name"),
        brand: required(data.brand, "brand"), model: required(data.model, "model"),
        category: required(data.category, "category"), dailyRate: required(data.dailyRate, "dailyRate"),
      },
    });
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() body: EquipmentDto) {
    const { totalQty, availableQty, ...data } = equipmentFields(body);
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "equipment", id);
      const current = totalQty === undefined
        ? await tx.equipment.findUniqueOrThrow({ where: { id } })
        : await setTotalStock(tx, id, totalQty);
      if (availableQty !== undefined && availableQty !== current.availableQty) {
        throw new BadRequestException("availableQty is calculated from stock and checkout movements");
      }
      if (data.status && ["MAINTENANCE", "RETIRED"].includes(data.status) &&
          await tx.reservation.count({ where: { equipmentId: id, status: { in: activeReservations } } })) {
        throw new ConflictException("Resolve active reservations before changing equipment status");
      }
      return tx.equipment.update({ where: { id }, data });
    });
  }

  @Delete(":id")
  async remove(@Param("id") id: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "equipment", id);
      if (await tx.stockMove.count({ where: { equipmentId: id } })) {
        throw new ConflictException("Equipment has stock movement history");
      }
      return tx.equipment.delete({ where: { id } });
    });
  }
}
