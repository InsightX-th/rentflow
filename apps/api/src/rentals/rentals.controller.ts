import {
  BadRequestException, Body, ConflictException, Controller, Get, Param, Post, Query, Req, UseFilters,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import type { SessionRequest } from "../auth/session.guard";
import { PrismaService } from "../prisma/prisma.service";
import { activeWarehouse, equipmentStock, peakBooked, reservationMovePrefix } from "./stock";
import { checkCapacity, DateInput, dates, lockRow, paging, Text, WorkflowErrors, dayWindow, overlapping } from "./workflow";

class PeriodDto {
  @Text() equipmentId: string;
  @DateInput() startDate: string;
  @DateInput() endDate: string;
}

class BookingDto extends PeriodDto {
  @Text() projectId: string;
  @IsInt() @Min(1) @Max(2147483647) qty: number;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
}

class KitBookingDto {
  @Text() kitId: string;
  @Text() projectId: string;
  @DateInput() startDate: string;
  @DateInput() endDate: string;
  @IsInt() @Min(1) @Max(10000) qty: number;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
}

class CheckoutDto {
  @Text() warehouseId: string;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
}

class ReturnDto {
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
}

class BookingQuery {
  @IsOptional() @Text() projectId?: string;
  @IsOptional() @Text() equipmentId?: string;
  @IsOptional() @IsIn(["RESERVED", "OUT", "RETURNED", "CANCELLED"]) status?: string;
  @IsOptional() @Text() page?: string;
  @IsOptional() @Text() pageSize?: string;
  @IsOptional() @Text() from?: string;
  @IsOptional() @Text() to?: string;
}

const include = {
  equipment: { select: { id: true, sku: true, name: true } },
  project: { select: { id: true, code: true, name: true } },
  units: { include: { unit: { select: { id: true, serialNumber: true } } } },
} satisfies Prisma.ReservationInclude;

const inactive = ["MAINTENANCE", "RETIRED"];

@Controller("rentals")
@UseFilters(WorkflowErrors)
export class RentalsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async findAll(@Query() query: BookingQuery) {
    const { page, pageSize, from, to, ...filters } = query;
    const where = { ...filters, ...overlapping(dayWindow(from, to)) };
    const { skip, take, ...pagination } = paging(page, pageSize);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.reservation.findMany({ where, include, skip, take, orderBy: [{ startDate: "desc" }, { id: "asc" }] }),
      this.prisma.reservation.count({ where }),
    ]);
    return { items, total, ...pagination };
  }

  @Get("availability")
  async availability(@Query() query: PeriodDto) {
    const { startDate, endDate } = dates(query.startDate, query.endDate);
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "equipment", query.equipmentId);
      const stock = await equipmentStock(tx, query.equipmentId);
      const capacity = inactive.includes(stock.equipment.status) ? 0 : stock.equipment.totalQty - stock.unavailableUnits;
      return { availableQty: Math.max(0, capacity - peakBooked(stock.active, startDate, endDate)) };
    });
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.prisma.reservation.findUniqueOrThrow({ where: { id }, include });
  }

  @Post()
  create(@Body() data: BookingDto) {
    const period = dates(data.startDate, data.endDate);
    return this.prisma.$transaction(async (tx) => {
      await this.checkProjectPeriod(tx, data.projectId, period);
      return this.reserve(tx, { ...data, ...period });
    });
  }

  @Post("kits")
  bookKit(@Body() data: KitBookingDto) {
    const period = dates(data.startDate, data.endDate);
    return this.prisma.$transaction(async (tx) => {
      await this.checkProjectPeriod(tx, data.projectId, period);
      const kit = await tx.equipmentKit.findUniqueOrThrow({
        where: { id: data.kitId },
        select: { items: { select: { equipmentId: true, quantity: true }, orderBy: { equipmentId: "asc" } } },
      });
      if (!kit.items.length) throw new ConflictException("แพ็กเกจนี้ยังไม่มีอุปกรณ์");
      const reservations = [];
      for (const item of kit.items) {
        const qty = data.qty * item.quantity;
        if (qty > 2147483647) throw new BadRequestException("จำนวนอุปกรณ์ในแพ็กเกจสูงเกินไป");
        reservations.push(await this.reserve(tx, {
          ...period, projectId: data.projectId, equipmentId: item.equipmentId, qty, notes: data.notes,
        }));
      }
      return { items: reservations };
    });
  }

  private async checkProjectPeriod(tx: Prisma.TransactionClient, projectId: string, period: ReturnType<typeof dates>) {
    await lockRow(tx, "projects", projectId);
    const project = await tx.project.findUniqueOrThrow({ where: { id: projectId } });
    if (["CANCELLED", "COMPLETED"].includes(project.status)) throw new ConflictException("Project is closed");
    if (period.startDate < project.startDate || period.endDate > project.endDate) {
      throw new ConflictException("Reservation must be within the project dates");
    }
  }

  private async reserve(tx: Prisma.TransactionClient, data: {
    equipmentId: string; projectId: string; startDate: Date; endDate: Date; qty: number; notes?: string;
  }) {
    await lockRow(tx, "equipment", data.equipmentId);
    const stock = await equipmentStock(tx, data.equipmentId);
    if (inactive.includes(stock.equipment.status)) throw new ConflictException("Equipment is unavailable");
    checkCapacity(peakBooked(stock.active, data.startDate, data.endDate) + data.qty,
      stock.equipment.totalQty - stock.unavailableUnits);
    return tx.reservation.create({ data, include });
  }

  private async withBooking<T>(id: string, work: (
    tx: Prisma.TransactionClient, booking: Prisma.ReservationGetPayload<object>,
  ) => Promise<T>) {
    return this.prisma.$transaction(async (tx) => {
      const { projectId, equipmentId } = await tx.reservation.findUniqueOrThrow({ where: { id } });
      await lockRow(tx, "projects", projectId);
      await lockRow(tx, "equipment", equipmentId);
      const current = await tx.reservation.findUniqueOrThrow({ where: { id } });
      return work(tx, current);
    });
  }

  @Post(":id/checkout")
  checkout(@Param("id") id: string, @Body() data: CheckoutDto, @Req() req: SessionRequest) {
    return this.withBooking(id, async (tx, booking) => {
      if (booking.status !== "RESERVED") throw new ConflictException("Reservation must be RESERVED");
      await activeWarehouse(tx, data.warehouseId);
      const stock = await equipmentStock(tx, booking.equipmentId);
      const now = new Date();
      if (inactive.includes(stock.equipment.status) || booking.qty > stock.equipment.availableQty || booking.endDate <= now) {
        throw new ConflictException("Equipment is unavailable for checkout");
      }
      checkCapacity(peakBooked(stock.active.filter((row) => row.id !== id), now, booking.endDate, now) + booking.qty,
        stock.equipment.totalQty - stock.unavailableUnits);
      const recorded = stock.active.find((row) => row.id === id)?.units ?? [];
      const pinned = new Set(recorded.map((unit) => unit.unitId));
      const assignedElsewhere = new Set(stock.active.filter((row) =>
        row.id !== id && row.status === "RESERVED" && row.startDate < booking.endDate && row.endDate > now)
        .flatMap((row) => row.units.map((unit) => unit.unitId)));
      const candidates = stock.units.filter((unit) => unit.warehouseId === data.warehouseId && !assignedElsewhere.has(unit.id) &&
        (unit.status === "AVAILABLE" || (unit.status === "RESERVED" && pinned.has(unit.id))));
      const ordered = [...candidates.filter((unit) => pinned.has(unit.id)), ...candidates.filter((unit) => !pinned.has(unit.id))];
      const selected = ordered.slice(0, booking.qty);
      if (recorded.some((unit) => !selected.some((item) => item.id === unit.unitId)) ||
          booking.qty - selected.length > stock.bulkTotal - stock.bulkOut) {
        throw new ConflictException("Insufficient physical stock in this warehouse");
      }
      for (const unit of selected) {
        const link = recorded.find((row) => row.unitId === unit.id);
        if (link) {
          await tx.reservationUnit.update({ where: { id: link.id }, data: { outAt: now, returnedAt: null } });
        } else {
          await tx.reservationUnit.create({ data: { reservationId: id, unitId: unit.id, outAt: now } });
        }
      }
      await tx.equipmentUnit.updateMany({ where: { id: { in: selected.map((unit) => unit.id) } }, data: { status: "OUT" } });
      await tx.equipment.update({ where: { id: booking.equipmentId }, data: { availableQty: { decrement: booking.qty } } });
      await tx.stockMove.create({
        data: {
          type: "OUT", equipmentId: booking.equipmentId, projectId: booking.projectId,
          qty: booking.qty, warehouseId: data.warehouseId, reference: reservationMovePrefix + id, notes: data.notes, createdBy: req.user.id,
        },
      });
      return tx.reservation.update({ where: { id }, data: { status: "OUT" }, include });
    });
  }

  @Post(":id/return")
  checkin(@Param("id") id: string, @Body() data: ReturnDto, @Req() req: SessionRequest) {
    return this.withBooking(id, async (tx, booking) => {
      if (booking.status !== "OUT") throw new ConflictException("Reservation must be OUT");
      const checkout = await tx.stockMove.findFirst({
        where: { equipmentId: booking.equipmentId, projectId: booking.projectId, reference: reservationMovePrefix + id, type: "OUT" },
      });
      if (!checkout) throw new ConflictException("Checkout stock movement is missing");
      const units = await tx.reservationUnit.findMany({ where: { reservationId: id, returnedAt: null } });
      const stock = await tx.equipment.findUniqueOrThrow({ where: { id: booking.equipmentId } });
      if (stock.availableQty + booking.qty > stock.totalQty) throw new ConflictException("Stock quantities are inconsistent");
      await tx.reservationUnit.updateMany({ where: { reservationId: id, returnedAt: null }, data: { returnedAt: new Date() } });
      await tx.equipmentUnit.updateMany({ where: { id: { in: units.map((unit) => unit.unitId) } }, data: { status: "AVAILABLE" } });
      await tx.equipment.update({ where: { id: booking.equipmentId }, data: { availableQty: { increment: booking.qty } } });
      await tx.stockMove.create({
        data: {
          type: "IN", equipmentId: booking.equipmentId, projectId: booking.projectId,
          qty: booking.qty, warehouseId: checkout.warehouseId, reference: reservationMovePrefix + id, notes: data.notes, createdBy: req.user.id,
        },
      });
      return tx.reservation.update({ where: { id }, data: { status: "RETURNED" }, include });
    });
  }

  @Post(":id/cancel")
  cancel(@Param("id") id: string) {
    return this.withBooking(id, async (tx, booking) => {
      if (booking.status !== "RESERVED") throw new ConflictException("Reservation must be RESERVED");
      const units = await tx.reservationUnit.findMany({ where: { reservationId: id }, select: { unitId: true } });
      await tx.equipmentUnit.updateMany({
        where: {
          id: { in: units.map((unit) => unit.unitId) }, status: "RESERVED",
          reservations: { none: { reservationId: { not: id }, reservation: { status: "RESERVED" } } },
        },
        data: { status: "AVAILABLE" },
      });
      return tx.reservation.update({ where: { id }, data: { status: "CANCELLED" }, include });
    });
  }
}
