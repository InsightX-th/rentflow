import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PROJECT_STATUSES } from "@rentflow/shared";
import { canAccess, type Subject } from "../auth/permissions";
import { billingDay, invoiceBalance } from "../invoices/balance";
import { PrismaService } from "../prisma/prisma.service";
import { rentalRate } from "../projects/pricing";
import { equipmentStock, peakBooked } from "../rentals/stock";
import { dayWindow, overlapping } from "../rentals/workflow";
import type { ToolSpec } from "./local-model";

export type Asker = Subject & { id: string; name: string };
type Input = Record<string, unknown>;
interface Tool { resource: string; description: string; properties: Record<string, object>; required?: string[]; run: (input: Input, asker: Asker) => Promise<unknown> }

const DAY = 86_400_000;
const text = (value: unknown) => typeof value === "string" ? value.trim().slice(0, 100) : "";
const contains = (value: string) => ({ contains: value, mode: Prisma.QueryMode.insensitive });
const day = { type: "string", description: "YYYY-MM-DD" };
const search = { type: "string", description: "Part of a name or code. Leave out for everything." };
const window = (input: Input) => dayWindow(text(input.from) || undefined, text(input.to) || undefined);
const may = (asker: Asker, resource: string) => canAccess(asker, `/api/${resource}`, "GET");

/** Read-only look-ups. Each one is offered only to people who may open that section themselves. */
@Injectable()
export class AssistantTools {
  constructor(private readonly db: PrismaService) {}

  private readonly tools: Readonly<Record<string, Tool>> = {
    find_projects: {
      resource: "projects", description: "Rental projects (jobs) by name, code or customer, status, and period.",
      properties: { search, status: { type: "string", enum: [...PROJECT_STATUSES] }, from: day, to: day },
      run: (input) => {
        const query = text(input.search);
        return this.db.project.findMany({
          where: {
            ...overlapping(window(input)), status: text(input.status) || undefined,
            ...(query ? { OR: [{ name: contains(query) }, { code: contains(query) }, { customer: { name: contains(query) } }] } : {}),
          },
          take: 20, orderBy: { startDate: "asc" },
          select: { code: true, name: true, status: true, venue: true, province: true, startDate: true, endDate: true, customer: { select: { name: true } } },
        });
      },
    },
    project_details: {
      resource: "projects", description: "One project: booked equipment, crew and deliveries.", properties: { code: { type: "string", description: "Project code" } }, required: ["code"],
      run: async (input, asker) => {
        const project = await this.db.project.findFirst({
          where: { code: { equals: text(input.code), mode: "insensitive" } },
          select: {
            id: true, code: true, name: true, status: true, warehouseStage: true, venue: true, startDate: true, endDate: true, notes: true, customer: { select: { name: true } },
            reservations: { where: { status: { not: "CANCELLED" } }, select: { qty: true, status: true, equipment: { select: { name: true, sku: true } } } },
            assignments: { select: { role: true, status: true, startDate: true, endDate: true, user: { select: { name: true } } } },
          },
        });
        if (!project) return { error: "Project not found" };
        const { id, reservations, assignments, ...details } = project;
        return {
          ...details, ...(may(asker, "rentals") ? { equipment: reservations } : {}), ...(may(asker, "team") ? { crew: assignments } : {}),
          ...(may(asker, "transport") ? { deliveries: await this.db.transportTrip.findMany({ where: { projectId: id }, select: { type: true, scheduledAt: true, from: true, to: true, status: true } }) } : {}),
        };
      },
    },
    check_availability: {
      resource: "equipment", description: "How many pieces of matching equipment are free for a whole period, with daily price.",
      properties: { search, from: day, to: day }, required: ["search", "from", "to"],
      run: async (input) => {
        const query = text(input.search);
        const period = window(input);
        if (!query || !period) return { error: "search, from and to are required" };
        const found = await this.db.equipment.findMany({
          where: { OR: [{ name: contains(query) }, { sku: contains(query) }, { category: contains(query) }, { categoryRef: { name: contains(query) } }] }, take: 10, select: { id: true },
        });
        return Promise.all(found.map(async ({ id }) => {
          const { equipment, unavailableUnits, active } = await equipmentStock(this.db, id);
          const capacity = ["MAINTENANCE", "RETIRED"].includes(equipment.status) ? 0 : equipment.totalQty - unavailableUnits;
          return { name: equipment.name, sku: equipment.sku, total: equipment.totalQty, free: Math.max(0, capacity - peakBooked(active, period.gte, period.lte)), dailyRateBaht: rentalRate(equipment), priceIs: equipment.rateType === "FLAT" ? "flat per booking" : "per day" };
        }));
      },
    },
    unpaid_invoices: {
      resource: "invoices", description: "Invoices with money still owed, oldest due date first.", properties: { search: { type: "string", description: "Part of a customer name" } },
      run: async (input) => {
        const query = text(input.search);
        const rows = await this.db.invoice.findMany({
          where: { status: { in: ["SENT", "PARTIAL", "OVERDUE"] }, ...(query ? { customer: { name: contains(query) } } : {}) }, take: 30, orderBy: { dueDate: "asc" },
          select: { number: true, total: true, paid: true, dueDate: true, customer: { select: { name: true } } },
        });
        const today = billingDay();
        return rows.map(({ total, paid, ...row }) => ({ ...row, owedBaht: invoiceBalance({ total, paid }), late: row.dueDate < today }));
      },
    },
    find_customers: {
      resource: "customers", description: "Customers with contact details.", properties: { search }, required: ["search"],
      run: (input) => this.db.customer.findMany({
        where: { name: contains(text(input.search)) }, take: 10, select: { name: true, contact: true, phone: true, email: true, province: true, creditDays: true },
      }),
    },
    open_repairs: {
      resource: "maintenance", description: "Equipment waiting for or under repair.", properties: {},
      run: () => this.db.maintenanceLog.findMany({
        where: { status: { not: "DONE" } }, take: 30, orderBy: { createdAt: "asc" },
        select: { description: true, status: true, createdAt: true, equipment: { select: { name: true } }, unit: { select: { serialNumber: true } } },
      }),
    },
    my_tasks: {
      resource: "tasks", description: "Open tasks of the person asking.", properties: {},
      run: (_input, asker) => this.db.task.findMany({
        where: { status: { not: "DONE" }, OR: [{ assigneeId: asker.id }, { assigneeId: null, createdById: asker.id }] }, take: 30, orderBy: { dueAt: "asc" },
        select: { title: true, status: true, priority: true, dueAt: true, project: { select: { name: true } } },
      }),
    },
  };

  specs(asker: Asker): ToolSpec[] {
    return Object.entries(this.tools).filter(([, tool]) => may(asker, tool.resource)).map(([name, { description, properties, required = [] }]) => ({
      type: "function", function: { name, description, parameters: { type: "object", properties, required } },
    }));
  }

  /** The model picks names and arguments, so both are checked again here. */
  async run(name: string, input: string, asker: Asker): Promise<string> {
    const tool = Object.hasOwn(this.tools, name) ? this.tools[name] : undefined;
    if (!tool || !may(asker, tool.resource)) return JSON.stringify({ error: "Not available to this user" });
    try {
      const parsed: unknown = JSON.parse(input || "{}");
      return JSON.stringify(await tool.run(parsed && typeof parsed === "object" ? parsed as Input : {}, asker)).slice(0, 12_000);
    } catch {
      return JSON.stringify({ error: "Invalid arguments" });
    }
  }

  /** Today's facts, always in the prompt, so models without tool support can still answer the everyday questions. */
  async snapshot(asker: Asker) {
    const now = new Date();
    const soon = new Date(now.getTime() + 14 * DAY);
    const [projects, late, owed, repairs] = await Promise.all([
      may(asker, "projects") ? this.db.project.findMany({
        where: { status: { notIn: ["CANCELLED", "COMPLETED"] }, startDate: { lte: soon }, endDate: { gte: now } }, orderBy: { startDate: "asc" }, take: 15,
        select: { code: true, name: true, status: true, startDate: true, endDate: true, venue: true },
      }) : undefined,
      may(asker, "rentals") ? this.db.reservation.findMany({
        where: { status: "OUT", endDate: { lt: now } }, take: 15, select: { qty: true, endDate: true, equipment: { select: { name: true } }, project: { select: { code: true } } },
      }) : undefined,
      may(asker, "invoices") ? this.db.invoice.aggregate({ where: { status: { in: ["SENT", "PARTIAL", "OVERDUE"] } }, _sum: { total: true, paid: true }, _count: true }) : undefined,
      may(asker, "maintenance") ? this.db.maintenanceLog.count({ where: { status: { not: "DONE" } } }) : undefined,
    ]);
    return {
      projectsNext14Days: projects, equipmentNotReturnedOnTime: late, openRepairs: repairs,
      unpaidInvoices: owed && { count: owed._count, baht: invoiceBalance(owed._sum) },
    };
  }
}
