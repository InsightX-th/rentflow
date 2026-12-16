import { Controller, Get, Req } from "@nestjs/common";
import { PROJECT_STAGES } from "@rentflow/shared";
import { canAccess } from "../auth/permissions";
import type { SessionRequest } from "../auth/session.guard";
import { activeReservations, peakBooked } from "../rentals/stock";
import { PrismaService } from "../prisma/prisma.service";

@Controller("dashboard")
export class DashboardController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("stats")
  async stats(@Req() request: SessionRequest) {
    const financeVisible = canAccess(request.user, "/api/invoices", "GET");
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
        where: { status: { in: PROJECT_STAGES.slice(PROJECT_STAGES.indexOf("CONFIRMED"), PROJECT_STAGES.indexOf("INVOICED")) } },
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
  async upcoming(@Req() request: SessionRequest) {
    if (!canAccess(request.user, "/api/projects", "GET")) return [];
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
  async operations(@Req() request: SessionRequest) {
    const seesStock = canAccess(request.user, "/api/equipment", "GET");
    const seesRentals = canAccess(request.user, "/api/rentals", "GET");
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
    return {
      shortageCount: seesStock ? shortages.length : 0, shortages: seesStock ? shortages.slice(0, 10) : [],
      overdueCount: seesRentals ? overdue.length : 0, overdue: seesRentals ? overdue.slice(0, 10) : [],
      scheduleCount: seesRentals ? schedule.length : 0, schedule: seesRentals ? schedule.slice(0, 20) : [],
    };
  }

  /** Next job, 14-day booking calendar, deliveries for 7 days and double-booked people or vehicles. */
  @Get("overview")
  async overview(@Req() request: SessionRequest) {
    const may = (resource: string) => canAccess(request.user, `/api/${resource}`, "GET");
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const horizon = new Date(today.getTime() + 14 * 86_400_000);
    const nextWeek = new Date(now.getTime() + 7 * 86_400_000);
    const [calendar, trips, assignments] = await Promise.all([
      may("projects") ? this.prisma.project.findMany({
        where: { status: { notIn: ["CANCELLED", "COMPLETED"] }, startDate: { lt: horizon }, endDate: { gte: today } },
        orderBy: [{ startDate: "asc" }, { id: "asc" }], take: 14,
        select: {
          id: true, code: true, name: true, venue: true, province: true, startDate: true, endDate: true, status: true,
          customer: { select: { name: true } }, reservations: { where: { status: { not: "CANCELLED" } }, select: { qty: true } },
        },
      }) : [],
      may("transport") ? this.prisma.transportTrip.findMany({
        where: { scheduledAt: { gte: today, lte: nextWeek }, status: { not: "CANCELLED" } },
        orderBy: [{ scheduledAt: "asc" }, { id: "asc" }], take: 8,
        select: { id: true, type: true, scheduledAt: true, from: true, to: true, vehicleId: true, projectId: true, vehicle: { select: { plate: true } } },
      }) : [],
      may("team") ? this.prisma.assignment.findMany({
        where: { endDate: { gte: today }, startDate: { lt: horizon }, status: { not: "DECLINED" } },
        orderBy: { startDate: "asc" }, select: { userId: true, startDate: true, endDate: true },
      }) : [],
    ]);
    const names = new Map((await this.prisma.project.findMany({
      where: { id: { in: may("projects") ? trips.flatMap((trip) => trip.projectId ?? []) : [] } }, select: { id: true, name: true },
    })).map((project) => [project.id, project.name]));
    const projects = calendar.map(({ reservations, ...project }) => ({
      ...project, quantity: may("rentals") ? reservations.reduce((sum, row) => sum + row.qty, 0) : null,
    }));
    const lastEnd = new Map<string, Date>();
    let crewConflicts = 0;
    for (const row of assignments) {
      const end = lastEnd.get(row.userId);
      if (end && row.startDate < end) crewConflicts++;
      if (!end || row.endDate > end) lastEnd.set(row.userId, row.endDate);
    }
    return {
      next: projects.find((project) => project.startDate > now) ?? null, calendar: projects, crewConflicts,
      trips: trips.map((trip) => ({ ...trip, project: trip.projectId ? names.get(trip.projectId) ?? null : null })),
    };
  }

  @Get("revenue-trend")
  async revenueTrend() {
    const months: { month: string; value: number; paid: number }[] = [];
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
      const received = await this.prisma.payment.aggregate({ where: { paidAt: { gte: d, lt: next } }, _sum: { amount: true } });
      months.push({
        month: d.toLocaleDateString("th-TH", { month: "short" }),
        value: Number(agg._sum.total || 0),
        paid: Number(received._sum.amount || 0),
      });
    }
    return months;
  }
}