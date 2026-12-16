import type { Prisma } from "@prisma/client";
import { activeReservations, peakBooked } from "../rentals/stock";

/** Bookings that are out or start before the horizon, and equipment they need more of than there is. */
export const upcomingStock = async (db: Prisma.TransactionClient, now: Date, horizon: Date) => {
  const rows = await db.reservation.findMany({
    where: { status: { in: activeReservations }, startDate: { lte: horizon }, OR: [{ endDate: { gte: now } }, { status: "OUT" }] },
    orderBy: [{ startDate: "asc" }, { id: "asc" }],
    select: {
      id: true, equipmentId: true, projectId: true, startDate: true, endDate: true, qty: true, status: true,
      equipment: { select: { id: true, name: true, totalQty: true, status: true } }, project: { select: { name: true } },
    },
  });
  const byEquipment = new Map<string, typeof rows>();
  for (const row of rows) byEquipment.set(row.equipmentId, [...byEquipment.get(row.equipmentId) ?? [], row]);
  const unavailable = new Map((await db.equipmentUnit.groupBy({
    by: ["equipmentId"], where: { equipmentId: { in: [...byEquipment.keys()] }, status: { in: ["MAINTENANCE", "RETIRED"] } }, _count: true,
  })).map((row) => [row.equipmentId, row._count]));
  const shortages = [...byEquipment].flatMap(([id, bookings]) => {
    const { equipment } = bookings[0];
    const capacity = ["MAINTENANCE", "RETIRED"].includes(equipment.status) ? 0 : equipment.totalQty - (unavailable.get(id) ?? 0);
    const missing = peakBooked(bookings, now, horizon, now) - capacity;
    return missing > 0 ? [{ id, name: equipment.name, quantity: missing, projects: [...new Set(bookings.map((row) => row.project.name))] }] : [];
  }).sort((a, b) => b.quantity - a.quantity);
  return { rows, shortages };
};

/** People booked on two jobs at once. Each entry is the later job and the one it runs into. */
export const crewConflicts = async (db: Prisma.TransactionClient, from: Date, horizon: Date) => {
  const shifts = await db.assignment.findMany({
    where: { endDate: { gte: from }, startDate: { lt: horizon }, status: { not: "DECLINED" } }, orderBy: [{ startDate: "asc" }, { id: "asc" }],
    select: { id: true, userId: true, startDate: true, endDate: true, user: { select: { name: true } }, project: { select: { name: true } } },
  });
  const latest = new Map<string, (typeof shifts)[number]>();
  return shifts.flatMap((shift) => {
    const before = latest.get(shift.userId);
    if (!before || shift.endDate > before.endDate) latest.set(shift.userId, shift);
    return before && shift.startDate < before.endDate ? [{ shift, before }] : [];
  });
};
