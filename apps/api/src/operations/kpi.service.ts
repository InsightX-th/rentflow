import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { canAccess, type Subject } from "../auth/permissions";
import { rentalRules } from "../projects/pricing";
import { PrismaService } from "../prisma/prisma.service";

/** KPI page → the section whose read permission it needs. */
const pages: Readonly<Record<string, string>> = {
  tasks: "tasks", quotations: "rentals", contracts: "rentals", customers: "customers", suppliers: "suppliers",
  invoices: "invoices", subrentals: "subrentals", maintenance: "maintenance", inspections: "inspections",
  transport: "transport", time: "time", activity: "activity", warehouse: "inventory",
};
export const kpiResource = (page: string): string | undefined => Object.hasOwn(pages, page) ? pages[page] : undefined;

const DAY = 86_400_000;
const unpaid = ["SENT", "PARTIAL", "OVERDUE"];
const amount = (value: Prisma.Decimal | null | undefined) => Number(value ?? 0);
type Viewer = Subject & { id: string };
type Kpis = Record<string, number>;

@Injectable()
export class KpiService {
  constructor(private readonly db: PrismaService) {}

  async badges(user: Viewer): Promise<Kpis> {
    const may = (resource: string) => canAccess(user, `/api/${resource}`, "GET");
    const [tasks, quotations, maintenance, invoices] = await Promise.all([
      may("tasks") ? this.db.task.count({ where: { ...this.myTasks(user), status: { not: "DONE" } } }) : 0,
      may("rentals") ? this.db.quotation.count({ where: { status: "SENT" } }) : 0,
      may("maintenance") ? this.db.maintenanceLog.count({ where: { status: { not: "DONE" } } }) : 0,
      may("invoices") ? this.db.invoice.count({ where: { status: { in: unpaid } } }) : 0,
    ]);
    return { tasks, quotations, maintenance, invoices };
  }

  page(page: string, user: Viewer): Promise<Kpis> {
    const readers: Record<string, () => Promise<Kpis>> = {
      tasks: () => this.tasks(user), quotations: () => this.quotations(), contracts: () => this.contracts(),
      customers: () => this.customers(user), suppliers: () => this.suppliers(), invoices: () => this.invoices(),
      subrentals: () => this.subrentals(), maintenance: () => this.maintenance(), inspections: () => this.inspections(),
      transport: () => this.transport(), time: () => this.time(user), activity: () => this.activity(), warehouse: () => this.warehouse(),
    };
    return readers[page]();
  }

  private myTasks(user: Viewer): Prisma.TaskWhereInput {
    return { OR: [{ assigneeId: user.id }, { assigneeId: null, createdById: user.id }] };
  }

  private today() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  private month() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }

  private async tasks(user: Viewer) {
    const mine = this.myTasks(user);
    const today = this.today();
    const open = { ...mine, status: { not: "DONE" } };
    const [pending, overdue, dueToday, done] = await Promise.all([
      this.db.task.count({ where: open }),
      this.db.task.count({ where: { ...open, dueAt: { lt: new Date() } } }),
      this.db.task.count({ where: { ...open, dueAt: { gte: today, lt: new Date(today.getTime() + DAY) } } }),
      this.db.task.count({ where: { ...mine, status: "DONE" } }),
    ]);
    return { pending, overdue, dueToday, done };
  }

  private async quotations() {
    const groups = await this.db.quotation.groupBy({ by: ["status"], _count: true, _sum: { total: true } });
    const of = (status: string) => groups.find((group) => group.status === status);
    const accepted = of("ACCEPTED")?._count ?? 0;
    const decided = accepted + (of("REJECTED")?._count ?? 0) + (of("EXPIRED")?._count ?? 0);
    const expiring = await this.db.quotation.count({
      where: { status: "SENT", validUntil: { gte: new Date(), lte: new Date(Date.now() + 3 * DAY) } },
    });
    return {
      waiting: of("SENT")?._count ?? 0, waitingValue: amount(of("SENT")?._sum.total),
      accepted, acceptedValue: amount(of("ACCEPTED")?._sum.total),
      winRate: decided ? Math.round(accepted / decided * 100) : 0, decided, expiring,
    };
  }

  private async contracts() {
    const [total, waiting, active, held] = await Promise.all([
      this.db.contract.count(),
      this.db.contract.count({ where: { status: "ACTIVE", acceptedAt: null } }),
      this.db.contract.count({ where: { status: "ACTIVE" } }),
      this.db.contract.aggregate({ where: { status: "ACTIVE" }, _sum: { securityDeposit: true } }),
    ]);
    return { total, waiting, active, held: amount(held._sum.securityDeposit) };
  }

  private async customers(user: Viewer): Promise<Kpis> {
    const [total, companies, recent] = await Promise.all([
      this.db.customer.count(), this.db.customer.count({ where: { type: "COMPANY" } }),
      this.db.customer.count({ where: { projects: { some: { startDate: { gte: new Date(Date.now() - 182 * DAY) } } } } }),
    ]);
    if (!canAccess(user, "/api/invoices", "GET")) return { total, companies, recent };
    const { outstanding, overdue } = await this.invoices();
    return { total, companies, recent, outstanding, overdue };
  }

  private async suppliers() {
    const [total, active, spent] = await Promise.all([
      this.db.supplier.count(), this.db.subrental.count({ where: { status: "ACTIVE" } }),
      this.db.subrental.findMany({ where: { status: { not: "CANCELLED" } }, select: { rate: true, qty: true } }),
    ]);
    return { total, active, spent: spent.reduce((sum, row) => sum + amount(row.rate) * row.qty, 0) };
  }

  private async invoices() {
    const open = (where: Prisma.InvoiceWhereInput) =>
      this.db.invoice.aggregate({ where, _sum: { total: true, paid: true }, _count: true });
    const [outstanding, overdue, received, drafts] = await Promise.all([
      open({ status: { in: unpaid } }),
      open({ status: { in: unpaid }, dueDate: { lt: this.today() } }),
      this.db.payment.aggregate({ where: { paidAt: { gte: this.month() } }, _sum: { amount: true }, _count: true }),
      this.db.invoice.count({ where: { status: "DRAFT" } }),
    ]);
    const balance = (row: typeof outstanding) => amount(row._sum.total) - amount(row._sum.paid);
    return {
      outstanding: balance(outstanding), outstandingCount: outstanding._count, overdue: balance(overdue), overdueCount: overdue._count,
      received: amount(received._sum.amount), receivedCount: received._count, drafts,
    };
  }

  private async subrentals() {
    const [active, returned] = await Promise.all([
      this.db.subrental.findMany({ where: { status: "ACTIVE" }, select: { qty: true, endDate: true } }),
      this.db.subrental.count({ where: { status: "RETURNED" } }),
    ]);
    const month = await this.db.subrental.findMany({
      where: { status: { not: "CANCELLED" }, startDate: { gte: this.month() } }, select: { rate: true, qty: true },
    });
    return {
      active: active.length, pieces: active.reduce((sum, row) => sum + row.qty, 0), returned,
      late: active.filter((row) => row.endDate < new Date()).length,
      cost: month.reduce((sum, row) => sum + amount(row.rate) * row.qty, 0),
    };
  }

  private async maintenance() {
    const [open, working, cost, blocked] = await Promise.all([
      this.db.maintenanceLog.count({ where: { status: "OPEN" } }),
      this.db.maintenanceLog.count({ where: { status: "IN_PROGRESS" } }),
      this.db.maintenanceLog.aggregate({ where: { finishedAt: { gte: this.month() } }, _sum: { cost: true } }),
      this.db.equipmentUnit.count({ where: { status: "MAINTENANCE" } }),
    ]);
    return { open, working, cost: amount(cost._sum.cost), blocked };
  }

  private async inspections() {
    const since = { gte: new Date(Date.now() - 30 * DAY) };
    const [total, passed, failed, notes] = await Promise.all([
      this.db.inspection.count({ where: { createdAt: since } }),
      this.db.inspection.count({ where: { createdAt: since, result: "PASS" } }),
      this.db.inspection.count({ where: { createdAt: since, result: "FAIL" } }),
      this.db.inspection.count({ where: { createdAt: since, result: "NOTE" } }),
    ]);
    return { total, failed, notes, passRate: total ? Math.round(passed / total * 100) : 0 };
  }

  private async transport() {
    const today = this.today();
    const week = { gte: today, lt: new Date(today.getTime() + 7 * DAY) };
    const [vehicles, trips, moving, done] = await Promise.all([
      this.db.vehicle.count({ where: { isActive: true } }),
      this.db.transportTrip.count({ where: { scheduledAt: week, status: { not: "CANCELLED" } } }),
      this.db.transportTrip.count({ where: { status: "IN_PROGRESS" } }),
      this.db.transportTrip.count({ where: { status: "DONE", scheduledAt: { gte: this.month() } } }),
    ]);
    return { vehicles, trips, moving, done };
  }

  private async time(user: Viewer) {
    // Same visibility as the time list: staff only see their own hours.
    const everyone = ["OWNER", "PROJECT_MANAGER", "FINANCE"].includes(user.role);
    const logs = await this.db.timeLog.findMany({
      where: { clockIn: { gte: new Date(Date.now() - 30 * DAY) }, ...(everyone ? {} : { userId: user.id }) },
      select: { clockIn: true, clockOut: true, userId: true },
    });
    const { overtimeHours } = await rentalRules(this.db);
    const hours = logs.map((log) => log.clockOut ? (log.clockOut.getTime() - log.clockIn.getTime()) / 3_600_000 : 0);
    return {
      hours: Math.round(hours.reduce((sum, value) => sum + value, 0) * 10) / 10,
      overtime: Math.round(hours.reduce((sum, value) => sum + Math.max(0, value - overtimeHours), 0) * 10) / 10,
      entries: logs.length, working: logs.filter((log) => !log.clockOut).length,
    };
  }

  private async activity() {
    const now = Date.now();
    const [total, day, users] = await Promise.all([
      this.db.activityLog.count(), this.db.activityLog.count({ where: { createdAt: { gte: new Date(now - DAY) } } }),
      this.db.activityLog.findMany({ where: { createdAt: { gte: new Date(now - 7 * DAY) } }, distinct: ["userId"], select: { userId: true } }),
    ]);
    return { total, day, users: users.length };
  }

  private async warehouse() {
    const now = new Date();
    const [preparing, out, overdue, broken] = await Promise.all([
      this.db.project.count({ where: { status: { in: ["CONFIRMED", "PREPARING"] }, startDate: { gte: now, lte: new Date(now.getTime() + 3 * DAY) } } }),
      this.db.reservation.aggregate({ where: { status: "OUT" }, _sum: { qty: true } }),
      this.db.reservation.aggregate({ where: { status: "OUT", endDate: { lt: now } }, _sum: { qty: true } }),
      this.db.equipmentUnit.count({ where: { status: "MAINTENANCE" } }),
    ]);
    return { preparing, out: out._sum.qty ?? 0, overdue: overdue._sum.qty ?? 0, broken };
  }
}
