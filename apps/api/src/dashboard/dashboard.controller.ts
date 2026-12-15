import { Controller, Get, Req } from "@nestjs/common";
import type { SessionRequest } from "../auth/session.guard";
import { activeReservations, peakBooked } from "../rentals/stock";
import { PrismaService } from "../prisma/prisma.service";

@Controller("dashboard")
export class DashboardController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("stats")
  async stats(@Req() request: SessionRequest) {
    const financeVisible = ["OWNER", "PROJECT_MANAGER", "FINANCE"].includes(request.user.role);
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const in14Days = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

    const [
      revenueThisMonth,
      revenueLastMonth,
      receivables,
      overdue,
      equipmentOut,
      equipmentTotal,
      equipmentAvailable,
      equipmentMaintenance,
      activeProjects,
      upcomingJobs,
    ] = await this.prisma.$transaction([
      this.prisma.invoice.aggregate({
        where: { issueDate: { gte: startOfMonth }, status: { not: "CANCELLED" } },
        _sum: { total: true },
      }),
      this.prisma.invoice.aggregate({
        where: {
          issueDate: { gte: startOfLastMonth, lt: startOfMonth },
          status: { not: "CANCELLED" },
        },
        _sum: { total: true },
      }),
      this.prisma.invoice.aggregate({
        where: { status: { in: ["SENT", "PARTIAL", "OVERDUE"] } },
        _sum: { total: true, paid: true },
      }),
      this.prisma.invoice.aggregate({
        where: { status: "OVERDUE" },
        _sum: { total: true, paid: true },
      }),
      this.prisma.equipmentUnit.count({ where: { status: "OUT" } }),
      this.prisma.equipmentUnit.count(),
      this.prisma.equipmentUnit.count({ where: { status: "AVAILABLE" } }),
      this.prisma.equipmentUnit.count({ where: { status: "MAINTENANCE" } }),
      this.prisma.project.count({
        where: { status: { in: ["CONFIRMED", "IN_PROGRESS"] } },
      }),
      this.prisma.project.count({
        where: { startDate: { gte: now, lte: in14Days } },
      }),
    ]);

    const finance = financeVisible ? {
      revenueThisMonth: Number(revenueThisMonth._sum.total || 0),
      revenueLastMonth: Number(revenueLastMonth._sum.total || 0),
      receivables:
        Number(receivables._sum.total || 0) - Number(receivables._sum.paid || 0),
      overdue: Number(overdue._sum.total || 0) - Number(overdue._sum.paid || 0),
    } : {};
    return { ...finance, equipmentOut, equipmentTotal, equipmentAvailable, equipmentMaintenance, activeProjects, upcomingJobs };
  }

  @Get("upcoming")
  async upcoming() {
    const now = new Date();
    const in14Days = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    return this.prisma.project.findMany({
      where: {
        startDate: { gte: now, lte: in14Days },
        status: { not: "CANCELLED" },
      },
      orderBy: { startDate: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        startDate: true,
        endDate: true,
        status: true,
        customer: { select: { id: true, name: true } },
      },
    });
  }

  @Get("operations")
  async operations() {
    const now = new Date();
    const nextWeek = new Date(now.getTime() + 7 * 86_400_000);
    const horizon = new Date(now.getTime() + 14 * 86_400_000);
    const rows = await this.prisma.reservation.findMany({
      where: { status: { in: activeReservations }, startDate: { lte: horizon },
        OR: [{ endDate: { gte: now } }, { status: "OUT" }] },
      orderBy: [{ startDate: "asc" }, { id: "asc" }],
      select: { id: true, equipmentId: true, projectId: true, startDate: true, endDate: true, qty: true, status: true,
        equipment: { select: { id: true, name: true, totalQty: true, status: true } },
        project: { select: { name: true } } },
    });
    const byEquipment = new Map<string, typeof rows>();
    for (const row of rows) {
      const bookings = byEquipment.get(row.equipmentId) ?? [];
      bookings.push(row);
      byEquipment.set(row.equipmentId, bookings);
    }
    const unavailable = await this.prisma.equipmentUnit.groupBy({
      by: ["equipmentId"], where: { equipmentId: { in: [...byEquipment.keys()] },
        status: { in: ["MAINTENANCE", "RETIRED"] } }, _count: true,
    });
    const unavailableCount = new Map(unavailable.map(row => [row.equipmentId, row._count]));
    const shortages = Array.from(byEquipment.entries()).flatMap(([equipmentId, bookings]) => {
      const equipment = bookings[0].equipment;
      const capacity = ["MAINTENANCE", "RETIRED"].includes(equipment.status) ? 0 : equipment.totalQty - (unavailableCount.get(equipmentId) ?? 0);
      const missing = peakBooked(bookings, now, horizon, now) - capacity;
      return missing > 0 ? [{ id: equipmentId, name: equipment.name, quantity: missing }] : [];
    }).sort((a, b) => b.quantity - a.quantity);
    const overdue = rows.filter(row => row.status === "OUT" && row.endDate < now);
    const schedule = rows.flatMap(row => {
      const items = [];
      if (row.status === "RESERVED" && row.startDate >= now && row.startDate <= nextWeek) {
        items.push({ id: row.id, equipment: row.equipment.name, project: row.project.name, day: row.startDate, type: "OUT" });
      }
      if (row.endDate >= now && row.endDate <= nextWeek) {
        items.push({ id: row.id, equipment: row.equipment.name, project: row.project.name, day: row.endDate, type: "IN" });
      }
      return items;
    }).sort((a, b) => a.day.getTime() - b.day.getTime());
    return { shortageCount: shortages.length, shortages: shortages.slice(0, 10),
      overdueCount: overdue.length, overdue: overdue.slice(0, 10),
      scheduleCount: schedule.length, schedule: schedule.slice(0, 20) };
  }

  @Get("revenue-trend")
  async revenueTrend() {
    const months: { month: string; value: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const next = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const agg = await this.prisma.invoice.aggregate({
        where: {
          issueDate: { gte: d, lt: next },
          status: { not: "CANCELLED" },
        },
        _sum: { total: true },
      });
      months.push({
        month: d.toLocaleDateString("th-TH", { month: "short" }),
        value: Number(agg._sum.total || 0),
      });
    }
    return months;
  }
}