import { ConflictException, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { checkCapacity } from "./workflow";

export const activeReservations = ["RESERVED", "OUT"];
export const reservationMovePrefix = "reservation:";

export const equipmentStock = async (tx: Prisma.TransactionClient, id: string) => {
  const equipment = await tx.equipment.findUniqueOrThrow({ where: { id } });
  const units = await tx.equipmentUnit.findMany({
    where: { equipmentId: id }, orderBy: [{ serialNumber: "asc" }, { id: "asc" }],
  });
  const active = await tx.reservation.findMany({
    where: { equipmentId: id, status: { in: activeReservations } },
    include: { units: true },
  });
  const checkedOut = active.filter((reservation) => reservation.status === "OUT");
  const checkedOutUnits = new Set(checkedOut.flatMap((reservation) =>
    reservation.units.filter((unit) => !unit.returnedAt).map((unit) => unit.unitId)));
  const unavailableUnits = units.filter((unit) =>
    ["MAINTENANCE", "RETIRED"].includes(unit.status) || (unit.status === "OUT" && !checkedOutUnits.has(unit.id))).length;
  const bulkTotal = Math.max(0, equipment.totalQty - units.length);
  const bulkOut = checkedOut
    .reduce((qty, reservation) => qty + Math.max(0, reservation.qty - reservation.units.filter((unit) => !unit.returnedAt).length), 0);
  return { equipment, units, active, unavailableUnits, bulkTotal, bulkOut };
};

export const peakBooked = (active: Pick<Prisma.ReservationGetPayload<object>, "startDate" | "endDate" | "qty" | "status">[],
  from: Date, to?: Date, now = new Date()) => {
  const start = from.getTime();
  const end = to?.getTime() ?? Infinity;
  const events: { at: number; delta: number }[] = [];
  for (const booking of active) {
    let begins = booking.startDate.getTime();
    let ends = booking.endDate.getTime();
    if (booking.status === "OUT") {
      begins = Math.min(begins, now.getTime());
      if (ends <= now.getTime()) ends = Infinity;
    }
    if (begins < end && ends > start) {
      events.push({ at: Math.max(begins, start), delta: booking.qty });
      events.push({ at: Math.min(ends, end), delta: -booking.qty });
    }
  }
  // Returns at the same instant as another booking starts free capacity first.
  events.sort((a, b) => a.at === b.at ? a.delta - b.delta : a.at - b.at);
  let qty = 0;
  let peak = 0;
  for (const event of events) {
    qty += event.delta;
    peak = Math.max(peak, qty);
  }
  return peak;
};

// The caller holds the equipment row lock throughout the change.
export const setTotalStock = async (tx: Prisma.TransactionClient, id: string, totalQty: number) => {
  const stock = await equipmentStock(tx, id);
  if (totalQty < stock.units.length + stock.bulkOut) {
    throw new ConflictException("Quantity cannot be lower than registered units and bulk equipment checked out");
  }
  checkCapacity(peakBooked(stock.active, new Date()), totalQty - stock.unavailableUnits);
  const availableQty = stock.equipment.availableQty + totalQty - stock.equipment.totalQty;
  if (availableQty < 0 || availableQty > totalQty) throw new ConflictException("Stock quantities are inconsistent");
  return tx.equipment.update({ where: { id }, data: { totalQty, availableQty } });
};

export const activeWarehouse = async (tx: Prisma.TransactionClient, id: string) => {
  const warehouse = await tx.warehouse.findFirst({ where: { id, isActive: true } });
  if (!warehouse) throw new NotFoundException("Active warehouse not found");
  return warehouse;
};
