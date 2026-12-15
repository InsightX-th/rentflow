import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { checkCapacity, lockRow } from "../rentals/workflow";
import { activeWarehouse, equipmentStock, peakBooked } from "../rentals/stock";
import type { CrewInput, MaintenanceInput, TripInput, RegisterUnitInput, UnitCodesInput } from "./operations.dto";

export const assetSummary = { id: true, name: true, sku: true } satisfies Prisma.EquipmentSelect;
export const projectSummary = { id: true, name: true, code: true } satisfies Prisma.ProjectSelect;
export const personSummary = { id: true, name: true } satisfies Prisma.UserSelect;
export const unitFields = {
  id: true, equipmentId: true, warehouseId: true, serialNumber: true, status: true, qrCode: true, rfidTag: true,
  equipment: { select: assetSummary }, warehouse: { select: { id: true, name: true } },
} satisfies Prisma.EquipmentUnitSelect;

export const dateRange = (startDate: string, endDate: string) => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (end <= start) throw new BadRequestException("วันสิ้นสุดต้องอยู่หลังวันเริ่ม");
  return { startDate: start, endDate: end };
};

export const cleanName = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) throw new BadRequestException("กรุณากรอกข้อมูลในช่องที่จำเป็น");
  return trimmed;
};

@Injectable()
export class OperationsService {
  constructor(private readonly db: PrismaService) {}

  async checkEquipment(tx: Prisma.TransactionClient, equipmentId: string, unitId?: string | null) {
    await tx.equipment.findUniqueOrThrow({ where: { id: equipmentId }, select: { id: true } });
    if (unitId) {
      await tx.equipmentUnit.findFirstOrThrow({ where: { id: unitId, equipmentId }, select: { id: true } });
    }
  }

  async saveMaintenance(body: MaintenanceInput, actor: string, id?: string) {
    return this.db.$transaction(async (tx) => {
      await lockRow(tx, "equipment", body.equipmentId);
      await this.checkEquipment(tx, body.equipmentId, body.unitId);
      const previous = id ? await tx.maintenanceLog.findUniqueOrThrow({ where: { id } }) : null;
      if (previous && (previous.unitId !== (body.unitId ?? null) || previous.equipmentId !== body.equipmentId)) {
        throw new BadRequestException("เปลี่ยนอุปกรณ์ของใบซ่อมเดิมไม่ได้");
      }
      const now = new Date();
      const starts = body.status === "IN_PROGRESS" && previous?.status !== "IN_PROGRESS";
      const finishes = body.status === "DONE" && previous?.status !== "DONE";
      if ((!previous && body.status !== "OPEN") || (previous?.status === "DONE" && body.status !== "DONE") ||
          (previous?.status === "IN_PROGRESS" && body.status === "OPEN")) {
        throw new ConflictException("เปลี่ยนสถานะการซ่อมไม่ได้");
      }
      if (starts && body.unitId) {
        const update = await tx.equipmentUnit.updateMany({
          where: { id: body.unitId, status: "AVAILABLE" }, data: { status: "MAINTENANCE" },
        });
        if (!update.count) throw new ConflictException("อุปกรณ์ต้องพร้อมใช้ก่อนเริ่มซ่อม");
        const inventory = await equipmentStock(tx, body.equipmentId);
        checkCapacity(peakBooked(inventory.active, now), inventory.equipment.totalQty - inventory.unavailableUnits);
        const stock = await tx.equipment.updateMany({
          where: { id: body.equipmentId, availableQty: { gt: 0 } }, data: { availableQty: { decrement: 1 } },
        });
        if (!stock.count) throw new ConflictException("อุปกรณ์ไม่มีจำนวนพร้อมใช้");
      }
      if (finishes && previous?.status === "IN_PROGRESS" && body.unitId) {
        const update = await tx.equipmentUnit.updateMany({
          where: { id: body.unitId, status: "MAINTENANCE" }, data: { status: "AVAILABLE" },
        });
        if (update.count) await tx.equipment.update({
          where: { id: body.equipmentId }, data: { availableQty: { increment: 1 } },
        });
      }
      const data = {
        ...body, description: cleanName(body.description), startedAt: starts ? now : undefined,
        finishedAt: finishes ? now : undefined,
      };
      return id ? tx.maintenanceLog.update({ where: { id }, data })
        : tx.maintenanceLog.create({ data: { ...data, reportedBy: actor } });
    });
  }

  saveCrew(body: CrewInput, id?: string) {
    return this.db.$transaction(async (tx) => {
      await lockRow(tx, "users", body.userId);
      await tx.user.findFirstOrThrow({ where: { id: body.userId, isActive: true }, select: { id: true } });
      const data = { ...body, ...dateRange(body.startDate, body.endDate) };
      const clash = await tx.assignment.findFirst({
        where: { id: id ? { not: id } : undefined, userId: data.userId, startDate: { lt: data.endDate }, endDate: { gt: data.startDate } },
        select: { id: true },
      });
      if (clash) throw new ConflictException("สมาชิกทีมมีงานทับช่วงเวลาดังกล่าว");
      return id ? tx.assignment.update({ where: { id }, data }) : tx.assignment.create({ data });
    });
  }

  async tripData(body: TripInput) {
    if (body.projectId) {
      await this.db.project.findUniqueOrThrow({ where: { id: body.projectId }, select: { id: true } });
    }
    return { ...body, scheduledAt: new Date(body.scheduledAt), from: cleanName(body.from), to: cleanName(body.to) };
  }

  private async ensureCodeAvailable(
    tx: Prisma.TransactionClient, { serialNumber, qrCode, rfidTag }: Partial<RegisterUnitInput>, excludedId?: string,
  ) {
    const codeTerms = [serialNumber, qrCode].filter((value): value is string => typeof value === "string");
    const duplicate = await tx.equipmentUnit.findFirst({
      where: {
        id: excludedId ? { not: excludedId } : undefined,
        OR: [
          ...(codeTerms.length ? [{ serialNumber: { in: codeTerms } }, { qrCode: { in: codeTerms } }] : []),
          ...(rfidTag ? [{ rfidTag }] : []),
        ],
      },
      select: { id: true },
    });
    if (duplicate) throw new ConflictException("รหัสนี้ถูกผูกกับอุปกรณ์ชิ้นอื่นแล้ว");
  }

  registerUnit(body: RegisterUnitInput) {
    return this.db.$transaction(async (tx) => {
      await lockRow(tx, "equipment", body.equipmentId);
      await activeWarehouse(tx, body.warehouseId);
      const stock = await equipmentStock(tx, body.equipmentId);
      if (stock.bulkTotal <= stock.bulkOut || stock.equipment.availableQty < 1 ||
          ["MAINTENANCE", "RETIRED"].includes(stock.equipment.status)) {
        throw new ConflictException("ไม่มีอุปกรณ์พร้อมใช้ที่ยังไม่ลงทะเบียนรายชิ้น");
      }
      const data = { ...body, serialNumber: cleanName(body.serialNumber),
        qrCode: body.qrCode == null ? body.qrCode : cleanName(body.qrCode),
        rfidTag: body.rfidTag == null ? body.rfidTag : cleanName(body.rfidTag) };
      await this.ensureCodeAvailable(tx, data);
      return tx.equipmentUnit.create({ data, select: unitFields });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  setUnitCodes(id: string, body: UnitCodesInput) {
    return this.db.$transaction(async (tx) => {
      await this.ensureCodeAvailable(tx, body, id);
      return tx.equipmentUnit.update({ where: { id }, data: body, select: unitFields });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}
