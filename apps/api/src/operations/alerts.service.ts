import { Injectable } from "@nestjs/common";
import { canAccess, type Subject } from "../auth/permissions";
import { PrismaService } from "../prisma/prisma.service";
import { crewConflicts, upcomingStock } from "./problems";

export interface Alert {
  /** Stays the same while the problem is the same, so "read" can be remembered. */
  id: string;
  tone: "error" | "warning" | "success";
  title: string;
  detail: string;
  at: Date;
  to: string;
}

const DAY = 86_400_000;
const severity = { error: 0, warning: 1, success: 2 };

/** Worked out from the records each time, so an alert disappears as soon as the problem is solved. */
@Injectable()
export class AlertsService {
  constructor(private readonly db: PrismaService) {}

  async list(viewer: Subject & { id: string }, limit = 50): Promise<Alert[]> {
    const may = (resource: string) => canAccess(viewer, `/api/${resource}`, "GET");
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const lastWeek = new Date(now.getTime() - 7 * DAY);
    const horizon = new Date(now.getTime() + 14 * DAY);
    const groups = await Promise.all([
      may("rentals") ? this.late(now) : [],
      may("equipment") && may("rentals") ? this.shortages(now, horizon) : [],
      may("team") ? this.conflicts(today, horizon) : [],
      may("invoices") ? this.unpaid(today) : [],
      may("inspections") ? this.damage(lastWeek) : [],
      may("tasks") ? this.tasks(viewer.id, now) : [],
      may("rentals") ? this.accepted(lastWeek) : [],
    ]);
    return groups.flat().sort((a, b) => severity[a.tone] - severity[b.tone] || b.at.getTime() - a.at.getTime()).slice(0, limit);
  }

  /** One per project: that is how equipment comes back. */
  private async late(now: Date): Promise<Alert[]> {
    const rows = await this.db.reservation.findMany({
      where: { status: "OUT", endDate: { lt: now } }, orderBy: { endDate: "asc" }, select: { projectId: true, qty: true, endDate: true, project: { select: { name: true } } },
    });
    const projects = new Map<string, { name: string; qty: number; at: Date }>();
    for (const row of rows) {
      const same = projects.get(row.projectId);
      projects.set(row.projectId, { name: row.project.name, qty: (same?.qty ?? 0) + row.qty, at: same?.at ?? row.endDate });
    }
    return [...projects].map(([id, { name, qty, at }]) => ({
      id: `late:${id}`, tone: "error", title: "อุปกรณ์ค้างคืนเกินกำหนด", detail: `${name} · ${qty} ชิ้น`, at, to: `/projects/${id}?tab=equipment`,
    }));
  }

  private async shortages(now: Date, horizon: Date): Promise<Alert[]> {
    const { shortages } = await upcomingStock(this.db, now, horizon);
    return shortages.map(({ id, name, quantity, projects }) => ({
      id: `short:${id}:${quantity}`, tone: "error", title: "อุปกรณ์ไม่พอใน 14 วัน", detail: `${name} ขาด ${quantity} · ${projects.slice(0, 2).join(", ")}`, at: now, to: "/timeline",
    }));
  }

  private async conflicts(from: Date, horizon: Date): Promise<Alert[]> {
    return (await crewConflicts(this.db, from, horizon)).map(({ shift, before }) => ({
      id: `crew:${shift.id}:${before.id}`, tone: "warning", title: "ทีมงานถูกจองซ้อน", detail: `${shift.user.name} · ${before.project.name} / ${shift.project.name}`, at: shift.startDate, to: "/crew",
    }));
  }

  private async unpaid(today: Date): Promise<Alert[]> {
    const rows = await this.db.invoice.findMany({
      where: { status: { in: ["SENT", "PARTIAL", "OVERDUE"] }, dueDate: { lt: today } }, orderBy: { dueDate: "asc" }, take: 20,
      select: { id: true, number: true, total: true, paid: true, dueDate: true, customer: { select: { name: true } } },
    });
    return rows.map((row) => ({
      id: `invoice:${row.id}`, tone: "error", title: "ใบแจ้งหนี้เกินกำหนดชำระ", at: row.dueDate, to: `/invoices/${row.id}`,
      detail: `${row.number} · ${row.customer.name} · ค้าง ฿${row.total.minus(row.paid).toNumber().toLocaleString("en-US")}`,
    }));
  }

  private async damage(since: Date): Promise<Alert[]> {
    const rows = await this.db.inspection.findMany({
      where: { result: "FAIL", createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, notes: true, createdAt: true, equipment: { select: { name: true } } },
    });
    return rows.map((row) => ({
      id: `inspection:${row.id}`, tone: "warning", title: "ตรวจสภาพไม่ผ่าน", detail: [row.equipment.name, row.notes].filter(Boolean).join(" · "), at: row.createdAt, to: "/inspections",
    }));
  }

  private async tasks(userId: string, now: Date): Promise<Alert[]> {
    const rows = await this.db.task.findMany({
      where: { OR: [{ assigneeId: userId }, { assigneeId: null, createdById: userId }], status: { not: "DONE" }, dueAt: { lte: new Date(now.getTime() + 7 * DAY) } },
      orderBy: { dueAt: "asc" }, take: 20, select: { id: true, title: true, dueAt: true },
    });
    return rows.flatMap((row) => row.dueAt ? [{
      // Overdue is news even to someone who read the reminder.
      id: `task:${row.id}:${row.dueAt < now ? "late" : "soon"}`, tone: row.dueAt < now ? "error" as const : "warning" as const,
      title: row.dueAt < now ? "งานเลยกำหนด" : "งานใกล้ครบกำหนด", detail: row.title, at: row.dueAt, to: `/tasks?q=${encodeURIComponent(row.title)}`,
    }] : []);
  }

  private async accepted(since: Date): Promise<Alert[]> {
    const rows = await this.db.quotation.findMany({
      where: { status: "ACCEPTED", updatedAt: { gte: since } }, orderBy: { updatedAt: "desc" }, take: 10, select: { id: true, number: true, updatedAt: true, customer: { select: { name: true } } },
    });
    return rows.map((row) => ({
      id: `quotation:${row.id}`, tone: "success", title: "ลูกค้าอนุมัติใบเสนอราคา", detail: `${row.number} · ${row.customer.name}`, at: row.updatedAt, to: `/quotations?open=${row.id}`,
    }));
  }
}
