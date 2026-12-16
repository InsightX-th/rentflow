import {
  BadRequestException, Body, ConflictException, Controller, Get, Param, Patch, Post, Query, Req, UseFilters,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Type } from "class-transformer";
import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested,
} from "class-validator";
import type { SessionRequest } from "../auth/session.guard";
import { PrismaService } from "../prisma/prisma.service";
import { activeWarehouse, equipmentStock, peakBooked, reservationMovePrefix } from "./stock";
import { advanceProject, checkCapacity, DateInput, dates, lockRow, paging, Text, WorkflowErrors, dayWindow, overlapping } from "./workflow";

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

class QuantityDto {
  @IsInt() @Min(1) @Max(2147483647) qty: number;
}

class CheckoutDto {
  @Text() warehouseId: string;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
}

class ReturnDto {
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
}

class ScanLineDto {
  @Text() reservationId: string;
  /** Pieces moving now: the scanned units plus any counted without a serial number. */
  @IsInt() @Min(1) @Max(2147483647) qty: number;
  @IsArray() @ArrayMaxSize(2000) @ArrayUnique() @IsString({ each: true }) @MaxLength(80, { each: true }) unitIds: string[];
}

class ScanDto {
  @IsIn(["OUT", "IN"]) direction: "OUT" | "IN";
  @Text() projectId: string;
  /** Required when checking out. */
  @IsOptional() @Text() warehouseId?: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @ArrayUnique((line: ScanLineDto) => line.reservationId)
  @ValidateNested({ each: true }) @Type(() => ScanLineDto) lines: ScanLineDto[];
}

/** What exactly was scanned. Without it, the whole booking moves and units are picked automatically. */
interface Scanned { qty: number; unitIds: string[] }
type Booking = Prisma.ReservationGetPayload<object>;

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
    if (["CANCELLED", "COMPLETED"].includes(project.status)) throw new ConflictException("โปรเจกต์นี้ปิดแล้ว");
    if (period.startDate < project.startDate || period.endDate > project.endDate) {
      throw new ConflictException("ช่วงจองต้องอยู่ในวันของโปรเจกต์");
    }
  }

  private async reserve(tx: Prisma.TransactionClient, data: {
    equipmentId: string; projectId: string; startDate: Date; endDate: Date; qty: number; notes?: string;
  }) {
    await lockRow(tx, "equipment", data.equipmentId);
    const stock = await equipmentStock(tx, data.equipmentId);
    if (inactive.includes(stock.equipment.status)) throw new ConflictException("อุปกรณ์นี้ซ่อมอยู่หรือปลดระวางแล้ว");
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

  @Patch(":id")
  changeQuantity(@Param("id") id: string, @Body() { qty }: QuantityDto) {
    return this.withBooking(id, async (tx, booking) => {
      if (booking.status !== "RESERVED") throw new ConflictException("แก้จำนวนได้เฉพาะรายการที่ยังไม่เบิกออก");
      const stock = await equipmentStock(tx, booking.equipmentId);
      const others = stock.active.filter((row) => row.id !== id);
      if (qty < (stock.active.find((row) => row.id === id)?.units.length ?? 0)) throw new ConflictException("จำนวนน้อยกว่าเครื่องที่จัดไว้ให้งานนี้แล้ว");
      if (qty > booking.qty) checkCapacity(peakBooked(others, booking.startDate, booking.endDate) + qty, stock.equipment.totalQty - stock.unavailableUnits);
      return tx.reservation.update({ where: { id }, data: { qty }, include });
    });
  }

  @Post(":id/checkout")
  checkout(@Param("id") id: string, @Body() data: CheckoutDto, @Req() req: SessionRequest) {
    return this.withBooking(id, (tx, booking) => this.moveOut(tx, booking, data, req.user.id));
  }

  @Post(":id/return")
  checkin(@Param("id") id: string, @Body() data: ReturnDto, @Req() req: SessionRequest) {
    return this.withBooking(id, (tx, booking) => this.moveIn(tx, booking, data, req.user.id));
  }

  /** Everything scanned for one project moves together, or nothing does. */
  @Post("scan")
  scan(@Body() data: ScanDto, @Req() req: SessionRequest) {
    const { warehouseId } = data;
    if (data.direction === "OUT" && !warehouseId) throw new BadRequestException("กรุณาเลือกคลัง");
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "projects", data.projectId);
      const ids = data.lines.map((line) => line.reservationId);
      const found = await tx.reservation.findMany({ where: { id: { in: ids }, projectId: data.projectId } });
      if (found.length !== ids.length) throw new ConflictException("มีรายการที่ไม่ได้อยู่ในโปรเจกต์นี้");
      // A fixed order keeps two scanners from waiting on each other's locks.
      for (const equipmentId of [...new Set(found.map((row) => row.equipmentId))].sort()) await lockRow(tx, "equipment", equipmentId);
      for (const line of data.lines) {
        const booking = await tx.reservation.findUniqueOrThrow({ where: { id: line.reservationId } });
        if (data.direction === "OUT" && warehouseId) await this.moveOut(tx, booking, { warehouseId }, req.user.id, line);
        else await this.moveIn(tx, booking, {}, req.user.id, line);
      }
      return { moved: data.lines.reduce((sum, line) => sum + line.qty, 0) };
    }, { timeout: 30_000 });
  }

  /** Detaches the pieces that are not moving into a booking of their own. Returns its id. */
  private async split(tx: Prisma.TransactionClient, booking: Booking, qty: number, status: string) {
    const { projectId, equipmentId, startDate, endDate, notes } = booking;
    const rest = await tx.reservation.create({ data: { projectId, equipmentId, startDate, endDate, notes, qty, status } });
    await tx.reservation.update({ where: { id: booking.id }, data: { qty: { decrement: qty } } });
    return rest.id;
  }

  /** Moves the warehouse board along once nothing in the project is left behind. */
  private async syncStage(tx: Prisma.TransactionClient, projectId: string) {
    const rows = await tx.reservation.findMany({ where: { projectId, status: { not: "CANCELLED" } }, select: { status: true } });
    if (rows.some((row) => row.status === "RESERVED")) {
      await advanceProject(tx, projectId, "PREPARING");
      return;
    }
    const warehouseStage = rows.some((row) => row.status === "OUT") ? "OUT" : "RETURNED";
    await tx.project.update({ where: { id: projectId }, data: { warehouseStage } });
    await advanceProject(tx, projectId, warehouseStage === "OUT" ? "DISPATCHED" : "RETURNED");
  }

  // Both moves run inside a transaction that already holds the project and equipment locks.
  private async moveOut(tx: Prisma.TransactionClient, booking: Booking, data: CheckoutDto, userId: string, scanned?: Scanned) {
    const { id } = booking;
    const qty = scanned?.qty ?? booking.qty;
    if (booking.status !== "RESERVED") throw new ConflictException("รายการนี้ไม่ได้อยู่ในสถานะจอง");
    if (qty > booking.qty || (scanned && scanned.unitIds.length > qty)) throw new ConflictException("จำนวนที่สแกนเกินจำนวนที่จอง");
    await activeWarehouse(tx, data.warehouseId);
    const stock = await equipmentStock(tx, booking.equipmentId);
    const now = new Date();
    if (inactive.includes(stock.equipment.status) || qty > stock.equipment.availableQty || booking.endDate <= now) {
      throw new ConflictException("อุปกรณ์ไม่พร้อมเบิก: จำนวนไม่พอ ซ่อมอยู่ หรือเลยวันคืนแล้ว");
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
    const selected = scanned ? candidates.filter((unit) => scanned.unitIds.includes(unit.id)) : ordered.slice(0, qty);
    if (scanned && selected.length !== scanned.unitIds.length) throw new ConflictException("มีเครื่องที่สแกนไม่พร้อมเบิกจากคลังนี้");
    const unused = recorded.filter((unit) => !selected.some((item) => item.id === unit.unitId));
    if ((!scanned && unused.length) || qty - selected.length > stock.bulkTotal - stock.bulkOut) {
      throw new ConflictException("ของที่ไม่มีรหัสในคลังนี้ไม่พอ กรุณาสแกนเครื่องที่ลงทะเบียนไว้");
    }
    const rest = qty < booking.qty ? await this.split(tx, booking, booking.qty - qty, "RESERVED") : null;
    if (rest) {
      await tx.reservationUnit.updateMany({ where: { id: { in: unused.map((unit) => unit.id) } }, data: { reservationId: rest } });
    } else if (unused.length) {
      // Other units were scanned in their place, so the ones set aside are free again.
      await tx.reservationUnit.deleteMany({ where: { id: { in: unused.map((unit) => unit.id) } } });
      await tx.equipmentUnit.updateMany({ where: { id: { in: unused.map((unit) => unit.unitId) }, status: "RESERVED" }, data: { status: "AVAILABLE" } });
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
    await tx.equipment.update({ where: { id: booking.equipmentId }, data: { availableQty: { decrement: qty } } });
    await tx.stockMove.create({
      data: {
        type: "OUT", equipmentId: booking.equipmentId, projectId: booking.projectId,
        qty, warehouseId: data.warehouseId, reference: reservationMovePrefix + id, notes: data.notes, createdBy: userId,
      },
    });
    const moved = await tx.reservation.update({ where: { id }, data: { status: "OUT" }, include });
    await this.syncStage(tx, booking.projectId);
    return moved;
  }

  private async moveIn(tx: Prisma.TransactionClient, booking: Booking, data: ReturnDto, userId: string, scanned?: Scanned) {
    const { id } = booking;
    const qty = scanned?.qty ?? booking.qty;
    if (booking.status !== "OUT") throw new ConflictException("รายการนี้ไม่ได้อยู่ระหว่างออกงาน");
    const checkout = await tx.stockMove.findFirst({
      where: { equipmentId: booking.equipmentId, projectId: booking.projectId, reference: reservationMovePrefix + id, type: "OUT" },
    });
    if (!checkout) throw new ConflictException("ไม่พบประวัติการเบิกของรายการนี้");
    const outside = await tx.reservationUnit.findMany({ where: { reservationId: id, returnedAt: null } });
    const units = scanned ? outside.filter((unit) => scanned.unitIds.includes(unit.unitId)) : outside;
    if (scanned && units.length !== scanned.unitIds.length) throw new ConflictException("มีเครื่องที่ไม่ได้เบิกไปกับรายการนี้");
    if (qty < units.length || qty - units.length > booking.qty - outside.length) throw new ConflictException("จำนวนที่คืนเกินจำนวนที่เบิก");
    const stock = await tx.equipment.findUniqueOrThrow({ where: { id: booking.equipmentId } });
    if (stock.availableQty + qty > stock.totalQty) throw new ConflictException("จำนวนสต็อกไม่ตรงกัน กรุณาติดต่อผู้ดูแลระบบ");
    // What is still outside keeps this booking and its checkout record; the returned part gets its own.
    const returnedId = qty < booking.qty ? await this.split(tx, booking, qty, "RETURNED") : id;
    await tx.reservationUnit.updateMany({
      where: { id: { in: units.map((unit) => unit.id) } }, data: { returnedAt: new Date(), reservationId: returnedId },
    });
    await tx.equipmentUnit.updateMany({ where: { id: { in: units.map((unit) => unit.unitId) } }, data: { status: "AVAILABLE" } });
    await tx.equipment.update({ where: { id: booking.equipmentId }, data: { availableQty: { increment: qty } } });
    await tx.stockMove.create({
      data: {
        type: "IN", equipmentId: booking.equipmentId, projectId: booking.projectId,
        qty, warehouseId: checkout.warehouseId, reference: reservationMovePrefix + returnedId, notes: data.notes, createdBy: userId,
      },
    });
    const moved = await tx.reservation.update({ where: { id: returnedId }, data: { status: "RETURNED" }, include });
    await this.syncStage(tx, booking.projectId);
    return moved;
  }

  @Post(":id/cancel")
  cancel(@Param("id") id: string) {
    return this.withBooking(id, async (tx, booking) => {
      if (booking.status !== "RESERVED") throw new ConflictException("รายการนี้ไม่ได้อยู่ในสถานะจอง");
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
