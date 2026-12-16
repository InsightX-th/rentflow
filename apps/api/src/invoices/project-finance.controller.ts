import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Param, Post, Req, UseFilters } from "@nestjs/common";
import { VAT_PERCENT } from "@rentflow/shared";
import { IsIn, IsInt, Max, Min, ValidateIf } from "class-validator";
import type { SessionRequest } from "../auth/session.guard";
import { PrismaService } from "../prisma/prisma.service";
import { projectCosts } from "../projects/costs";
import { projectPricing } from "../projects/pricing";
import { DateInput, documentSeries, IfProvided, lockRow, Money, nextNumber, Text, WorkflowErrors } from "../rentals/workflow";

class ProjectInvoiceDto {
  @IsIn(["DEPOSIT", "FINAL"]) kind!: "DEPOSIT" | "FINAL";
  /** Share of the agreed total; only used by DEPOSIT. */
  @ValidateIf((body: ProjectInvoiceDto) => body.kind === "DEPOSIT") @IsInt() @Min(1) @Max(100) percent?: number;
}

class ExpenseDto {
  @Text() projectId!: string;
  @IsIn(["TRAVEL", "FOOD", "VENUE", "MATERIAL", "OTHER"]) category!: string;
  @Text() description!: string;
  @Money() amount!: string | number;
  @IfProvided() @DateInput() spentAt?: string;
}

const DAY = 86_400_000;

/** Lives under /invoices so the finance permission covers it. */
@Controller("invoices")
@UseFilters(WorkflowErrors)
export class ProjectFinanceController {
  constructor(private readonly db: PrismaService) {}

  @Get("project/:id")
  async summary(@Param("id") id: string) {
    const [quotations, invoices, expenses, payments, pricing, costs] = await Promise.all([
      this.db.quotation.findMany({ where: { projectId: id }, orderBy: { createdAt: "desc" }, select: { id: true, number: true, title: true, status: true, total: true, validUntil: true } }),
      this.db.invoice.findMany({ where: { projectId: id }, orderBy: { issueDate: "desc" }, select: { id: true, number: true, status: true, total: true, paid: true, issueDate: true, dueDate: true } }),
      this.db.expense.findMany({ where: { projectId: id }, orderBy: { spentAt: "desc" } }),
      this.db.payment.findMany({ where: { invoice: { projectId: id } }, orderBy: { paidAt: "desc" }, select: { id: true, amount: true, method: true, reference: true, paidAt: true, invoice: { select: { id: true, number: true } } } }),
      projectPricing(this.db, id), projectCosts(this.db, [id]),
    ]);
    const billed = invoices.filter((row) => !["DRAFT", "CANCELLED"].includes(row.status));
    const invoiced = billed.reduce((sum, row) => sum + Number(row.total), 0);
    const paid = billed.reduce((sum, row) => sum + Number(row.paid), 0);
    const quoted = this.agreed(quotations);
    const cost = costs.get(id)!;
    // Before anything is billed, the agreed price is the best figure for the result.
    const revenue = invoiced || quoted || pricing.total;
    const beforeVat = revenue / (1 + VAT_PERCENT / 100);
    return {
      estimate: pricing.total, quoted, invoiced, paid, outstanding: invoiced - paid,
      revenue, beforeVat, costs: cost, profit: beforeVat - cost.total,
      margin: beforeVat ? Math.round((beforeVat - cost.total) / beforeVat * 1000) / 10 : 0,
      quotations, invoices, payments, expenses,
    };
  }

  /** Accepted quotations add up; without one, the newest still open is the offer on the table. */
  private agreed(quotations: { status: string; total: unknown }[]) {
    const accepted = quotations.filter((row) => row.status === "ACCEPTED");
    if (accepted.length) return accepted.reduce((sum, row) => sum + Number(row.total), 0);
    return Number(quotations.find((row) => ["DRAFT", "SENT"].includes(row.status))?.total ?? 0);
  }

  /** Drafts an invoice from the accepted price: a deposit, or whatever has not been billed yet. */
  @Post("project/:id")
  create(@Param("id") id: string, @Body() { kind, percent }: ProjectInvoiceDto) {
    return this.db.$transaction(async (tx) => {
      await lockRow(tx, "projects", id);
      const project = await tx.project.findUniqueOrThrow({
        where: { id }, include: { customer: true, quotations: { where: { status: "ACCEPTED" } }, invoices: { where: { status: { not: "CANCELLED" } } } },
      });
      if (!project.quotations.length) throw new ConflictException("ต้องมีใบเสนอราคาที่ลูกค้าอนุมัติแล้วก่อน");
      const satang = (rows: { total: unknown }[]) => rows.reduce((sum, row) => sum + Math.round(Number(row.total) * 100), 0);
      const agreed = satang(project.quotations);
      const left = agreed - satang(project.invoices);
      const total = kind === "FINAL" ? left : Math.round(agreed * (percent ?? 0) / 100);
      if (total <= 0) throw new ConflictException("ออกใบแจ้งหนี้ครบตามใบเสนอราคาแล้ว");
      if (total > left) throw new ConflictException("ยอดมัดจำมากกว่ายอดที่ยังไม่ได้ออกใบแจ้งหนี้");
      const subtotal = Math.round(total * 100 / (100 + VAT_PERCENT));
      const description = kind === "FINAL" ? `ค่าเช่าอุปกรณ์งวดสุดท้าย ${project.name}` : `มัดจำค่าเช่าอุปกรณ์ ${percent}% ${project.name}`;
      const used = await tx.invoice.findMany({ where: { number: { startsWith: documentSeries("INV") } }, select: { number: true } });
      return tx.invoice.create({ data: {
        number: nextNumber("INV", used), projectId: id, customerId: project.customerId,
        issueDate: new Date(), dueDate: new Date(Date.now() + (project.customer.creditDays || 7) * DAY),
        subtotal: subtotal / 100, vat: (total - subtotal) / 100, total: total / 100,
        items: [{ description, quantity: 1, unitPrice: subtotal / 100 }],
      } });
    });
  }

  @Post("expenses")
  addExpense(@Body() { amount, spentAt, ...body }: ExpenseDto, @Req() req: SessionRequest) {
    if (Number(amount) <= 0) throw new BadRequestException("จำนวนเงินต้องมากกว่าศูนย์");
    return this.db.expense.create({ data: {
      ...body, description: body.description.trim(), amount, spentAt: spentAt ? new Date(spentAt) : undefined, createdBy: req.user.id,
    } });
  }

  @Delete("expenses/:id")
  removeExpense(@Param("id") id: string) {
    return this.db.expense.delete({ where: { id } });
  }
}
