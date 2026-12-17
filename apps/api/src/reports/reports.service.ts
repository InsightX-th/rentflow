import { Injectable } from "@nestjs/common";
import { rentalDays } from "@rentflow/shared";
import { billingDay, invoiceBalance } from "../invoices/balance";
import { PrismaService } from "../prisma/prisma.service";
import { labourCost, projectCosts, subrentalCost } from "../projects/costs";
import { bookingPrice, rentalRules } from "../projects/pricing";

export type Format = "text" | "money" | "number" | "percent" | "date" | "days";
export type Cell = string | number | null;
export interface Report {
  kpis: { label: string; value: number; format: Format }[];
  /** One or two measures in the same unit. `time` draws columns in order; otherwise a ranked bar list. */
  chart: { format: Format; time: boolean; series: string[]; points: { label: string; values: number[] }[] };
  columns: { key: string; label: string; format: Format }[];
  rows: Record<string, Cell>[];
}
export interface Range { gte: Date; lte: Date }

const DAY = 86_400_000;
const billed = { notIn: ["DRAFT", "CANCELLED"] };
const open = ["SENT", "PARTIAL", "OVERDUE"];
const total = <T>(rows: readonly T[], value: (row: T) => number) => rows.reduce((sum, row) => sum + value(row), 0);
const percent = (part: number, whole: number) => whole ? Math.round(part / whole * 1000) / 10 : 0;
const round = (value: number) => Math.round(value * 100) / 100;
const grouped = <T>(rows: readonly T[], key: (row: T) => string): [string, T[]][] => {
  const groups = new Map<string, T[]>();
  for (const row of rows) groups.set(key(row), [...groups.get(key(row)) ?? [], row]);
  return [...groups];
};
const monthKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit" });
const monthLabel = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", month: "short", year: "2-digit" });
const top = <T>(rows: T[], label: (row: T) => string, ...values: ((row: T) => number)[]) =>
  rows.slice(0, 10).map((row) => ({ label: label(row), values: values.map((value) => value(row)) }));
/** Days of a booking that fall inside the range. */
const daysInside = (row: { startDate: Date; endDate: Date }, { gte, lte }: Range) => {
  const [start, end] = [Math.max(row.startDate.getTime(), gte.getTime()), Math.min(row.endDate.getTime(), lte.getTime())];
  return end > start ? rentalDays(new Date(start), new Date(end)) : 0;
};

// ponytail: every report reads its range into memory; move the sums into SQL if a range ever holds tens of thousands of rows.
@Injectable()
export class ReportsService {
  constructor(private readonly db: PrismaService) {}

  readonly builders: Readonly<Record<string, (range: Range) => Promise<Report>>> = {
    revenue: (range) => this.revenue(range), customers: (range) => this.customers(range), categories: (range) => this.categories(range),
    utilization: (range) => this.utilization(range), popular: (range) => this.popular(range), roi: (range) => this.roi(range),
    profit: (range) => this.profit(range), receivables: () => this.receivables(), maintenance: (range) => this.maintenance(range),
    subrentals: (range) => this.subrentals(range), labour: (range) => this.labour(range), stock: () => this.stock(),
  };

  private async revenue(range: Range): Promise<Report> {
    const [invoices, payments] = await Promise.all([
      this.db.invoice.findMany({ where: { issueDate: range, status: billed }, select: { issueDate: true, total: true } }),
      this.db.payment.findMany({ where: { paidAt: range }, select: { paidAt: true, amount: true } }),
    ]);
    const months = new Map<string, { month: string; count: number; invoiced: number; received: number }>();
    for (let at = range.gte.getTime(); at <= range.lte.getTime(); at += DAY) {
      const key = monthKey.format(at);
      if (!months.has(key)) months.set(key, { month: monthLabel.format(at), count: 0, invoiced: 0, received: 0 });
    }
    for (const row of invoices) {
      const month = months.get(monthKey.format(row.issueDate))!;
      month.count++;
      month.invoiced += Number(row.total);
    }
    for (const row of payments) months.get(monthKey.format(row.paidAt))!.received += Number(row.amount);
    const rows = [...months.values()];
    const invoiced = total(rows, (row) => row.invoiced);
    const received = total(rows, (row) => row.received);
    return {
      kpis: [
        { label: "ออกใบแจ้งหนี้", value: invoiced, format: "money" }, { label: "รับชำระ", value: received, format: "money" },
        { label: "ใบแจ้งหนี้", value: invoices.length, format: "number" },
        { label: "เฉลี่ยต่อใบ", value: invoices.length ? invoiced / invoices.length : 0, format: "money" },
      ],
      chart: { format: "money", time: true, series: ["ออกใบแจ้งหนี้", "รับชำระ"], points: rows.map((row) => ({ label: row.month, values: [row.invoiced, row.received] })) },
      columns: [
        { key: "month", label: "เดือน", format: "text" }, { key: "count", label: "ใบแจ้งหนี้", format: "number" },
        { key: "invoiced", label: "ออกใบแจ้งหนี้", format: "money" }, { key: "received", label: "รับชำระ", format: "money" },
      ],
      rows,
    };
  }

  private async customers(range: Range): Promise<Report> {
    const customers = await this.db.customer.findMany({
      where: { OR: [{ invoices: { some: { issueDate: range, status: billed } } }, { projects: { some: { startDate: range } } }] },
      select: {
        name: true, invoices: { where: { issueDate: range, status: billed }, select: { total: true, paid: true } },
        projects: { where: { startDate: range, status: { not: "CANCELLED" } }, select: { id: true } },
      },
    });
    const rows = customers.map((row) => {
      const invoiced = total(row.invoices, (item) => Number(item.total));
      const paid = total(row.invoices, (item) => Number(item.paid));
      return { customer: row.name, projects: row.projects.length, invoiced, paid, outstanding: round(invoiced - paid) };
    }).sort((a, b) => b.invoiced - a.invoiced);
    const invoiced = total(rows, (row) => row.invoiced);
    return {
      kpis: [
        { label: "ลูกค้าที่มีงาน", value: rows.length, format: "number" }, { label: "ยอดรวม", value: invoiced, format: "money" },
        { label: "ค้างชำระ", value: total(rows, (row) => row.outstanding), format: "money" },
        { label: "สัดส่วนลูกค้าอันดับ 1", value: percent(rows[0]?.invoiced ?? 0, invoiced), format: "percent" },
      ],
      chart: { format: "money", time: false, series: ["ออกใบแจ้งหนี้"], points: top(rows, (row) => row.customer, (row) => row.invoiced) },
      columns: [
        { key: "customer", label: "ลูกค้า", format: "text" }, { key: "projects", label: "โปรเจกต์", format: "number" }, { key: "invoiced", label: "ออกใบแจ้งหนี้", format: "money" },
        { key: "paid", label: "รับชำระ", format: "money" }, { key: "outstanding", label: "ค้างชำระ", format: "money" },
      ],
      rows,
    };
  }

  /** Bookings touching the range, valued at list price for their whole period. */
  private async bookings(range: Range) {
    const [rules, rows] = await Promise.all([rentalRules(this.db), this.db.reservation.findMany({
      where: { status: { not: "CANCELLED" }, startDate: { lte: range.lte }, endDate: { gte: range.gte }, project: { status: { not: "CANCELLED" } } },
      select: {
        equipmentId: true, projectId: true, qty: true, startDate: true, endDate: true,
        equipment: { select: { name: true, category: true, dailyRate: true, promoRate: true, rateType: true, categoryRef: { select: { name: true } } } },
      },
    })]);
    return rows.map((row) => ({ ...row, value: bookingPrice(row, rules).total, days: daysInside(row, range) }));
  }

  private async categories(range: Range): Promise<Report> {
    const bookings = await this.bookings(range);
    const named = new Map((await this.db.category.findMany({ select: { slug: true, name: true } })).map((row) => [row.slug, row.name]));
    const groups = new Map<string, { category: string; times: number; qty: number; value: number }>();
    for (const row of bookings) {
      const category = row.equipment.categoryRef?.name ?? named.get(row.equipment.category) ?? row.equipment.category;
      const group = groups.get(category) ?? { category, times: 0, qty: 0, value: 0 };
      groups.set(category, { category, times: group.times + 1, qty: group.qty + row.qty, value: group.value + row.value });
    }
    const rows = [...groups.values()].sort((a, b) => b.value - a.value);
    const value = total(rows, (row) => row.value);
    return {
      kpis: [
        { label: "มูลค่าเช่าตามราคาตั้ง", value, format: "money" }, { label: "หมวดที่ถูกเช่า", value: rows.length, format: "number" },
        { label: "จำนวนชิ้นที่เช่า", value: total(rows, (row) => row.qty), format: "number" },
        { label: "สัดส่วนหมวดอันดับ 1", value: percent(rows[0]?.value ?? 0, value), format: "percent" },
      ],
      chart: { format: "money", time: false, series: ["มูลค่าเช่า"], points: top(rows, (row) => row.category, (row) => row.value) },
      columns: [
        { key: "category", label: "หมวด", format: "text" }, { key: "times", label: "ครั้งที่เช่า", format: "number" },
        { key: "qty", label: "จำนวนชิ้น", format: "number" }, { key: "value", label: "มูลค่าเช่า", format: "money" }, { key: "share", label: "สัดส่วน", format: "percent" },
      ],
      rows: rows.map((row) => ({ ...row, share: percent(row.value, value) })),
    };
  }

  private async perEquipment(range: Range) {
    const [bookings, equipment] = await Promise.all([this.bookings(range), this.db.equipment.findMany({
      where: { status: { not: "RETIRED" } }, orderBy: { name: "asc" },
      select: { id: true, sku: true, name: true, totalQty: true, replacementValue: true },
    })]);
    return equipment.map((item) => {
      const own = bookings.filter((row) => row.equipmentId === item.id);
      return {
        ...item, times: new Set(own.map((row) => row.projectId)).size, qty: total(own, (row) => row.qty),
        used: total(own, (row) => row.qty * row.days), value: total(own, (row) => row.value),
      };
    });
  }

  private async utilization(range: Range): Promise<Report> {
    const days = Math.max(1, Math.round((range.lte.getTime() - range.gte.getTime()) / DAY));
    const rows = (await this.perEquipment(range)).map((row) => ({
      equipment: row.name, sku: row.sku, stock: row.totalQty, used: row.used, available: row.totalQty * days,
      rate: Math.min(100, percent(row.used, row.totalQty * days)),
    })).sort((a, b) => b.rate - a.rate);
    return {
      kpis: [
        { label: "อัตราการใช้งานรวม", value: Math.min(100, percent(total(rows, (row) => row.used), total(rows, (row) => row.available))), format: "percent" },
        { label: "รุ่นที่ถูกใช้", value: rows.filter((row) => row.used).length, format: "number" },
        { label: "รุ่นที่ไม่ถูกใช้", value: rows.filter((row) => !row.used).length, format: "number" },
        { label: "ช่วงที่คำนวณ", value: days, format: "days" },
      ],
      chart: { format: "percent", time: false, series: ["อัตราการใช้งาน"], points: top(rows, (row) => row.equipment, (row) => row.rate) },
      columns: [
        { key: "equipment", label: "อุปกรณ์", format: "text" }, { key: "sku", label: "SKU", format: "text" }, { key: "stock", label: "ในสต็อก", format: "number" },
        { key: "used", label: "ชิ้น-วันที่ใช้", format: "number" }, { key: "available", label: "ชิ้น-วันทั้งหมด", format: "number" }, { key: "rate", label: "อัตราการใช้งาน", format: "percent" },
      ],
      rows,
    };
  }

  private async popular(range: Range): Promise<Report> {
    const rows = (await this.perEquipment(range)).map((row) => ({ equipment: row.name, sku: row.sku, times: row.times, qty: row.qty, value: row.value }))
      .sort((a, b) => b.qty - a.qty || b.value - a.value);
    return {
      kpis: [
        { label: "จำนวนชิ้นที่เช่า", value: total(rows, (row) => row.qty), format: "number" }, { label: "มูลค่าเช่าตามราคาตั้ง", value: total(rows, (row) => row.value), format: "money" },
        { label: "รุ่นที่ถูกเช่า", value: rows.filter((row) => row.qty).length, format: "number" }, { label: "รุ่นที่ไม่มีใครเช่า", value: rows.filter((row) => !row.qty).length, format: "number" },
      ],
      chart: { format: "number", time: false, series: ["จำนวนชิ้น"], points: top(rows, (row) => row.equipment, (row) => row.qty) },
      columns: [
        { key: "equipment", label: "อุปกรณ์", format: "text" }, { key: "sku", label: "SKU", format: "text" }, { key: "times", label: "จำนวนงาน", format: "number" },
        { key: "qty", label: "จำนวนชิ้น", format: "number" }, { key: "value", label: "มูลค่าเช่า", format: "money" },
      ],
      rows,
    };
  }

  private async roi(range: Range): Promise<Report> {
    const [items, repairs] = await Promise.all([this.perEquipment(range),
      this.db.maintenanceLog.groupBy({ by: ["equipmentId"], where: { createdAt: range }, _sum: { cost: true } })]);
    const rows = items.map((row) => {
      const repair = Number(repairs.find((item) => item.equipmentId === row.id)?._sum.cost ?? 0);
      const invested = Number(row.replacementValue ?? 0) * row.totalQty;
      const net = row.value - repair;
      return { equipment: row.name, sku: row.sku, invested, value: row.value, repair, net, roi: invested ? percent(net, invested) : null };
    }).sort((a, b) => (b.roi ?? -Infinity) - (a.roi ?? -Infinity) || b.net - a.net);
    const known = rows.filter((row) => row.roi !== null);
    return {
      kpis: [
        { label: "มูลค่าอุปกรณ์", value: total(rows, (row) => row.invested), format: "money" }, { label: "มูลค่าเช่าตามราคาตั้ง", value: total(rows, (row) => row.value), format: "money" },
        { label: "ผลตอบแทนรวม", value: percent(total(known, (row) => row.net), total(known, (row) => row.invested)), format: "percent" },
        { label: "ยังไม่ระบุมูลค่าทดแทน", value: rows.length - known.length, format: "number" },
      ],
      chart: { format: "money", time: false, series: ["รายได้หักค่าซ่อม"], points: top([...rows].sort((a, b) => b.net - a.net), (row) => row.equipment, (row) => row.net) },
      columns: [
        { key: "equipment", label: "อุปกรณ์", format: "text" }, { key: "invested", label: "มูลค่าอุปกรณ์", format: "money" }, { key: "value", label: "มูลค่าเช่า", format: "money" },
        { key: "repair", label: "ค่าซ่อม", format: "money" }, { key: "net", label: "สุทธิ", format: "money" }, { key: "roi", label: "ผลตอบแทน", format: "percent" },
      ],
      rows,
    };
  }

  private async profit(range: Range): Promise<Report> {
    const projects = await this.db.project.findMany({
      where: { startDate: range, status: { not: "CANCELLED" } }, orderBy: { startDate: "desc" },
      select: { id: true, code: true, name: true, invoices: { where: { status: billed }, select: { subtotal: true } } },
    });
    const costs = await projectCosts(this.db, projects.map((row) => row.id));
    const rows = projects.map((row) => {
      const revenue = total(row.invoices, (item) => Number(item.subtotal));
      const cost = costs.get(row.id)!;
      return {
        project: row.name, code: row.code, revenue, labour: cost.labour, transport: cost.transport, subrental: cost.subrental, other: cost.other,
        profit: round(revenue - cost.total), margin: revenue ? percent(revenue - cost.total, revenue) : null,
      };
    }).sort((a, b) => b.profit - a.profit);
    const revenue = total(rows, (row) => row.revenue);
    const profit = total(rows, (row) => row.profit);
    return {
      kpis: [
        { label: "รายได้ก่อน VAT", value: revenue, format: "money" }, { label: "ต้นทุน", value: revenue - profit, format: "money" },
        { label: "กำไร", value: profit, format: "money" }, { label: "อัตรากำไร", value: percent(profit, revenue), format: "percent" },
      ],
      chart: { format: "money", time: false, series: ["กำไร"], points: top(rows, (row) => row.project, (row) => row.profit) },
      columns: [
        { key: "project", label: "โปรเจกต์", format: "text" }, { key: "code", label: "รหัส", format: "text" }, { key: "revenue", label: "รายได้ก่อน VAT", format: "money" },
        { key: "labour", label: "ค่าแรง", format: "money" }, { key: "transport", label: "ขนส่ง", format: "money" }, { key: "subrental", label: "เช่าช่วง", format: "money" },
        { key: "other", label: "อื่น ๆ", format: "money" }, { key: "profit", label: "กำไร", format: "money" }, { key: "margin", label: "อัตรากำไร", format: "percent" },
      ],
      rows,
    };
  }

  private async receivables(): Promise<Report> {
    const today = billingDay().getTime();
    const invoices = await this.db.invoice.findMany({
      where: { status: { in: open } }, orderBy: { dueDate: "asc" },
      select: { number: true, total: true, paid: true, dueDate: true, customer: { select: { name: true } } },
    });
    const rows = invoices.map((row) => ({
      number: row.number, customer: row.customer.name, dueDate: row.dueDate.toISOString(), outstanding: invoiceBalance(row),
      late: Math.max(0, (today - billingDay(row.dueDate).getTime()) / DAY),
    })).filter((row) => row.outstanding > 0);
    const buckets: [string, number, number][] = [["ยังไม่ครบกำหนด", 0, 0], ["เกิน 1–30 วัน", 1, 30], ["เกิน 31–60 วัน", 31, 60], ["เกิน 61–90 วัน", 61, 90], ["เกิน 90 วัน", 91, Infinity]];
    return {
      kpis: [
        { label: "ค้างชำระทั้งหมด", value: total(rows, (row) => row.outstanding), format: "money" },
        { label: "เกินกำหนด", value: total(rows.filter((row) => row.late), (row) => row.outstanding), format: "money" },
        { label: "ใบที่ค้าง", value: rows.length, format: "number" }, { label: "ค้างนานที่สุด", value: Math.max(0, ...rows.map((row) => row.late)), format: "days" },
      ],
      chart: {
        format: "money", time: false, series: ["ค้างชำระ"],
        points: buckets.map(([label, from, to]) => ({ label, values: [total(rows.filter((row) => row.late >= from && row.late <= to), (row) => row.outstanding)] })),
      },
      columns: [
        { key: "number", label: "เลขที่", format: "text" }, { key: "customer", label: "ลูกค้า", format: "text" }, { key: "dueDate", label: "ครบกำหนด", format: "date" },
        { key: "late", label: "เกินกำหนด", format: "days" }, { key: "outstanding", label: "ค้างชำระ", format: "money" },
      ],
      rows,
    };
  }

  private async maintenance(range: Range): Promise<Report> {
    const logs = await this.db.maintenanceLog.findMany({
      where: { createdAt: range }, orderBy: { createdAt: "desc" },
      select: { createdAt: true, type: true, status: true, description: true, cost: true, equipment: { select: { name: true } } },
    });
    const types: Record<string, string> = { REPAIR: "ซ่อม", PREVENTIVE: "บำรุงรักษา", CALIBRATION: "ปรับเทียบ" };
    const rows = logs.map((row) => ({
      date: row.createdAt.toISOString(), equipment: row.equipment.name, type: types[row.type] ?? row.type,
      description: row.description, status: row.status === "DONE" ? "เสร็จแล้ว" : row.status === "OPEN" ? "เปิด" : "กำลังดำเนินการ", cost: Number(row.cost ?? 0),
    }));
    const groups = grouped(rows, (row) => row.equipment)
      .map(([equipment, own]) => ({ equipment, cost: total(own, (row) => row.cost) })).sort((a, b) => b.cost - a.cost);
    const cost = total(rows, (row) => row.cost);
    return {
      kpis: [
        { label: "ค่าซ่อมบำรุงรวม", value: cost, format: "money" }, { label: "ใบงาน", value: rows.length, format: "number" },
        { label: "ยังไม่เสร็จ", value: logs.filter((row) => row.status !== "DONE").length, format: "number" }, { label: "เฉลี่ยต่อใบ", value: rows.length ? cost / rows.length : 0, format: "money" },
      ],
      chart: { format: "money", time: false, series: ["ค่าซ่อมบำรุง"], points: top(groups, (row) => row.equipment, (row) => row.cost) },
      columns: [
        { key: "date", label: "วันที่แจ้ง", format: "date" }, { key: "equipment", label: "อุปกรณ์", format: "text" }, { key: "type", label: "ประเภท", format: "text" },
        { key: "description", label: "รายละเอียด", format: "text" }, { key: "status", label: "สถานะ", format: "text" }, { key: "cost", label: "ค่าใช้จ่าย", format: "money" },
      ],
      rows,
    };
  }

  private async subrentals(range: Range): Promise<Report> {
    const items = await this.db.subrental.findMany({
      where: { status: { not: "CANCELLED" }, startDate: { lte: range.lte }, endDate: { gte: range.gte } }, orderBy: { startDate: "desc" },
      include: { supplier: { select: { name: true } } },
    });
    const projects = new Map((await this.db.project.findMany({ where: { id: { in: items.flatMap((row) => row.projectId ?? []) } }, select: { id: true, name: true } })).map((row) => [row.id, row.name]));
    const rows = items.map((row) => ({
      equipment: row.equipmentName, supplier: row.supplier?.name ?? "ไม่ระบุ", project: row.projectId ? projects.get(row.projectId) ?? null : null,
      startDate: row.startDate.toISOString(), qty: row.qty, cost: subrentalCost(row),
    }));
    const groups = grouped(rows, (row) => row.supplier)
      .map(([supplier, own]) => ({ supplier, cost: total(own, (row) => row.cost) })).sort((a, b) => b.cost - a.cost);
    return {
      kpis: [
        { label: "ค่าเช่าช่วงรวม", value: total(rows, (row) => row.cost), format: "money" }, { label: "รายการ", value: rows.length, format: "number" },
        { label: "จำนวนชิ้น", value: total(rows, (row) => row.qty), format: "number" }, { label: "ซัพพลายเออร์", value: groups.length, format: "number" },
      ],
      chart: { format: "money", time: false, series: ["ค่าเช่าช่วง"], points: top(groups, (row) => row.supplier, (row) => row.cost) },
      columns: [
        { key: "equipment", label: "อุปกรณ์", format: "text" }, { key: "supplier", label: "ซัพพลายเออร์", format: "text" }, { key: "project", label: "โปรเจกต์", format: "text" },
        { key: "startDate", label: "เริ่ม", format: "date" }, { key: "qty", label: "จำนวน", format: "number" }, { key: "cost", label: "ค่าใช้จ่าย", format: "money" },
      ],
      rows,
    };
  }

  private async labour(range: Range): Promise<Report> {
    const [assignments, logs] = await Promise.all([
      this.db.assignment.findMany({
        where: { startDate: { lte: range.lte }, endDate: { gte: range.gte }, status: { not: "DECLINED" } },
        select: { userId: true, projectId: true, dailyRate: true, startDate: true, endDate: true, status: true, user: { select: { name: true } } },
      }),
      this.db.timeLog.findMany({ where: { clockIn: range, clockOut: { not: null } }, select: { userId: true, clockIn: true, clockOut: true, user: { select: { name: true } } } }),
    ]);
    const { overtimeHours } = await rentalRules(this.db);
    const people = new Map([...assignments, ...logs].map((row) => [row.userId, row.user.name]));
    const rows = [...people].map(([id, person]) => {
      const own = assignments.filter((row) => row.userId === id);
      const hours = logs.filter((row) => row.userId === id).map((row) => (row.clockOut!.getTime() - row.clockIn.getTime()) / 3_600_000);
      return {
        person, jobs: new Set(own.map((row) => row.projectId)).size, days: total(own, (row) => rentalDays(row.startDate, row.endDate)),
        hours: round(total(hours, (value) => value)), overtime: round(total(hours, (value) => Math.max(0, value - overtimeHours))), cost: total(own, labourCost),
      };
    }).sort((a, b) => b.cost - a.cost || b.hours - a.hours);
    return {
      kpis: [
        { label: "ค่าแรงรวม", value: total(rows, (row) => row.cost), format: "money" }, { label: "ทีมงาน", value: rows.length, format: "number" },
        { label: "ชั่วโมงที่บันทึก", value: round(total(rows, (row) => row.hours)), format: "number" }, { label: "ชั่วโมงล่วงเวลา", value: round(total(rows, (row) => row.overtime)), format: "number" },
      ],
      chart: { format: "money", time: false, series: ["ค่าแรง"], points: top(rows, (row) => row.person, (row) => row.cost) },
      columns: [
        { key: "person", label: "ทีมงาน", format: "text" }, { key: "jobs", label: "โปรเจกต์", format: "number" }, { key: "days", label: "วันทำงาน", format: "number" },
        { key: "hours", label: "ชั่วโมงที่บันทึก", format: "number" }, { key: "overtime", label: "ล่วงเวลา", format: "number" }, { key: "cost", label: "ค่าแรง", format: "money" },
      ],
      rows,
    };
  }

  private async stock(): Promise<Report> {
    const units = await this.db.equipmentUnit.findMany({
      select: { status: true, warehouse: { select: { name: true } }, equipment: { select: { replacementValue: true } } },
    });
    const rows = grouped(units, (unit) => unit.warehouse?.name ?? "ไม่ระบุคลัง").map(([warehouse, own]) => {
      const count = (...status: string[]) => own.filter((unit) => status.includes(unit.status)).length;
      return {
        warehouse, total: own.length, available: count("AVAILABLE"), reserved: count("RESERVED"), out: count("OUT"), maintenance: count("MAINTENANCE"), retired: count("RETIRED"),
        value: total(own, (unit) => Number(unit.equipment.replacementValue ?? 0)),
      };
    }).sort((a, b) => b.total - a.total);
    return {
      kpis: [
        { label: "เครื่องที่ลงทะเบียน", value: units.length, format: "number" }, { label: "พร้อมใช้", value: total(rows, (row) => row.available), format: "number" },
        { label: "ออกงานอยู่", value: total(rows, (row) => row.out), format: "number" }, { label: "ซ่อมบำรุง", value: total(rows, (row) => row.maintenance), format: "number" },
      ],
      chart: { format: "number", time: false, series: ["จำนวนเครื่อง"], points: top(rows, (row) => row.warehouse, (row) => row.total) },
      columns: [
        { key: "warehouse", label: "คลัง", format: "text" }, { key: "total", label: "ทั้งหมด", format: "number" }, { key: "available", label: "พร้อมใช้", format: "number" },
        { key: "reserved", label: "จองแล้ว", format: "number" }, { key: "out", label: "ออกงาน", format: "number" }, { key: "maintenance", label: "ซ่อม", format: "number" },
        { key: "retired", label: "ปลดระวาง", format: "number" }, { key: "value", label: "มูลค่าทดแทน", format: "money" },
      ],
      rows,
    };
  }
}
