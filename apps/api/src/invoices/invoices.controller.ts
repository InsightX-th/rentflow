import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseFilters,
} from "@nestjs/common";
import type { Response } from "express";
import { invoiceDocument, receiptDocument } from "../documents/document-data";
import { PdfService } from "../rentals/pdf.service";
import { sendPdf } from "../rentals/send-pdf";
import { PrismaService } from "../prisma/prisma.service";
import { Prisma } from "@prisma/client";

import { InvoiceDto, PaymentDto } from "./invoice.dto";
import { invoiceBalance, overdueInvoices } from "./balance";
import { advanceProject, dayWindow, lockRow, paging, prismaJson, projectCustomer, referenceId, required, WorkflowErrors } from "../rentals/workflow";

const transitions: Readonly<Record<string, readonly string[]>> = {
  DRAFT: ["SENT", "CANCELLED"],
  SENT: ["OVERDUE", "CANCELLED"],
  OVERDUE: ["SENT", "CANCELLED"],
};

const invoiceFields = ({ items, project, customer, projectId, customerId, subtotal, vat, total, issueDate, dueDate, ...fields }: InvoiceDto) => {
  return {
    ...fields, subtotal, vat, total, issueDate, dueDate,
    projectId: referenceId(projectId, project, "projectId"),
    customerId: referenceId(customerId, customer, "customerId") ?? undefined,
    items: prismaJson(items),
  };
};

const invoiceTotal = (subtotal: Prisma.Decimal.Value, vat: Prisma.Decimal.Value, expected?: number | string) => {
  const total = new Prisma.Decimal(subtotal).add(vat);
  if (total.greaterThan("9999999999.99") || (expected !== undefined && !total.equals(expected))) {
    throw new BadRequestException("ยอดรวมต้องเท่ากับยอดก่อนภาษีบวกภาษี");
  }
  return total;
};

const invoiceDates = (issueDate: string | Date, dueDate: string | Date) => {
  const issue = new Date(issueDate);
  const due = new Date(dueDate);
  const issueDay = issue.toISOString().slice(0, 10);
  const dueDay = due.toISOString().slice(0, 10);
  if (dueDay < issueDay) throw new BadRequestException("dueDate must be on or after issueDate");
  return { issueDate: issue, dueDate: due };
};

@Controller("invoices")
@UseFilters(WorkflowErrors)
export class InvoicesController {
  constructor(private readonly prisma: PrismaService, private readonly pdfService: PdfService) {}

  @Get()
  async findAll(
    @Query("page") page = "1",
    @Query("pageSize") pageSize = "20",
    @Query("status") status?: string,
    @Query("search") search?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
  ) {
    const where: Prisma.InvoiceWhereInput = { issueDate: dayWindow(from, to) };
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { number: { contains: search, mode: "insensitive" } },
        { customer: { name: { contains: search, mode: "insensitive" } } },
      ];
    }

    const p = Math.min(10_000_000, Math.max(1, parseInt(page, 10) || 1));
    const ps = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20));

    const [items, total] = await this.prisma.$transaction([
      this.prisma.invoice.findMany({
        where,
        include: {
          customer: { select: { id: true, name: true } },
          project: { select: { id: true, code: true, name: true } },
        },
        orderBy: { issueDate: "desc" },
        skip: (p - 1) * ps,
        take: ps,
      }),
      this.prisma.invoice.count({ where }),
    ]);

    return { items, total, page: p, pageSize: ps };
  }

  @Get("summary")
  async summary() {
    const [receivables, overdue, paid] = await this.prisma.$transaction([
      this.prisma.invoice.aggregate({
        where: { status: { in: ["SENT", "PARTIAL", "OVERDUE"] } },
        _sum: { total: true, paid: true },
      }),
      this.prisma.invoice.aggregate({
        where: overdueInvoices(),
        _sum: { total: true, paid: true },
      }),
      this.prisma.invoice.aggregate({
        where: { status: "PAID" },
        _sum: { total: true },
      }),
    ]);

    return {
      outstanding: invoiceBalance(receivables._sum),
      overdue: invoiceBalance(overdue._sum),
      paidTotal: Number(paid._sum.total || 0),
    };
  }

  @Get("payments")
  async allPayments(@Query("page") page?: string, @Query("pageSize") pageSize?: string, @Query("method") method?: string,
    @Query("from") from?: string, @Query("to") to?: string) {
    const { take, skip, ...pagination } = paging(page, pageSize);
    const where: Prisma.PaymentWhereInput = { method, paidAt: dayWindow(from, to) };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where, take, skip, orderBy: [{ paidAt: "desc" }, { id: "asc" }],
        include: { invoice: { select: { id: true, number: true, customer: { select: { name: true } } } } },
      }),
      this.prisma.payment.count({ where }),
    ]);
    return { items, total, ...pagination };
  }

  @Get("payments/:id/pdf")
  async receiptPdf(@Param("id") id: string, @Res() response: Response) {
    const payment = await this.prisma.payment.findUniqueOrThrow({
      where: { id }, include: { invoice: { include: { customer: true, project: true, payments: { orderBy: [{ paidAt: "asc" }, { id: "asc" }] } } } },
    });
    const sequence = payment.invoice.payments.findIndex((row) => row.id === id) + 1;
    const company = await this.prisma.companyProfile.findFirst();
    sendPdf(response, `receipt-${payment.invoice.number}-${sequence}`,
      await this.pdfService.render(receiptDocument(company, payment.invoice, payment, sequence)));
  }

  @Get(":id/pdf")
  async pdf(@Param("id") id: string, @Res() response: Response) {
    const invoice = await this.prisma.invoice.findUniqueOrThrow({ where: { id }, include: { customer: true, project: true } });
    const company = await this.prisma.companyProfile.findFirst();
    sendPdf(response, `invoice-${invoice.number}`, await this.pdfService.render(invoiceDocument(company, invoice)));
  }

  @Get(":id")
  async findOne(@Param("id") id: string) {
    return this.prisma.invoice.findUniqueOrThrow({
      where: { id },
      include: {
        customer: true,
        project: true,
        payments: { orderBy: { paidAt: "desc" } },
      },
    });
  }

  @Post()
  async create(@Body() body: InvoiceDto) {
    const { subtotal, vat = 0, total: expected, issueDate, dueDate, ...data } = invoiceFields(body);
    const customerId = required(data.customerId, "customerId");
    const base = required(subtotal, "subtotal");
    if (data.status && !["DRAFT", "SENT"].includes(data.status)) {
      throw new BadRequestException("ใบแจ้งหนี้ใหม่ต้องเป็นร่างหรือส่งแล้ว");
    }
    const total = invoiceTotal(base, vat, expected);
    return this.prisma.$transaction(async (tx) => {
      await projectCustomer(tx, data.projectId, customerId);
      if (data.status === "SENT") await advanceProject(tx, data.projectId, "INVOICED", ["RETURNED"]);
      return tx.invoice.create({
        data: {
          ...data, ...invoiceDates(issueDate ?? new Date(), required(dueDate, "dueDate")),
          number: required(data.number, "number"), customerId, subtotal: base, vat, total,
        },
      });
    });
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() body: InvoiceDto) {
    const { subtotal, vat, total: expected, issueDate, dueDate, ...data } = invoiceFields(body);
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "invoices", id);
      const current = await tx.invoice.findUniqueOrThrow({ where: { id } });
      if (data.status && data.status !== current.status && !transitions[current.status]?.includes(data.status)) {
        throw new ConflictException("เปลี่ยนสถานะใบแจ้งหนี้แบบนี้ไม่ได้");
      }
      const financialFields = [subtotal, vat, expected, issueDate, dueDate, data.customerId, data.projectId, data.items, data.number];
      if (current.status !== "DRAFT" && financialFields.some((value) => value !== undefined)) {
        throw new ConflictException("แก้รายละเอียดใบแจ้งหนี้ได้เฉพาะฉบับร่าง");
      }
      if (data.status === "CANCELLED" && !current.paid.isZero()) {
        throw new ConflictException("ยกเลิกใบแจ้งหนี้ที่รับชำระแล้วไม่ได้");
      }
      if (data.customerId !== undefined || data.projectId !== undefined) {
        await projectCustomer(tx, data.projectId === undefined ? current.projectId : data.projectId, data.customerId ?? current.customerId);
      }
      const amounts = subtotal === undefined && vat === undefined && expected === undefined ? {} : {
        subtotal, vat, total: invoiceTotal(subtotal ?? current.subtotal, vat ?? current.vat, expected),
      };
      const period = issueDate === undefined && dueDate === undefined ? {} :
        invoiceDates(issueDate ?? current.issueDate, dueDate ?? current.dueDate);
      // A deposit is billed long before the event, so only a project whose equipment is back counts as invoiced.
      if (data.status === "SENT") await advanceProject(tx, current.projectId, "INVOICED", ["RETURNED"]);
      return tx.invoice.update({ where: { id }, data: { ...data, ...period, ...amounts } });
    });
  }

  @Post(":id/payments")
  async addPayment(@Param("id") id: string, @Body() data: PaymentDto) {
    const amount = new Prisma.Decimal(data.amount);
    if (amount.lessThanOrEqualTo(0)) throw new BadRequestException("จำนวนเงินต้องมากกว่าศูนย์");
    const method = data.method ?? "TRANSFER";
    const reference = data.reference?.trim() || null;
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "invoices", id);
      const invoice = await tx.invoice.findUniqueOrThrow({ where: { id } });
      if (data.requestId) {
        const prior = await tx.payment.findUnique({
          where: { invoiceId_requestId: { invoiceId: id, requestId: data.requestId } },
        });
        if (prior) {
          if (prior.amount.equals(amount) && prior.method === method && prior.reference === reference &&
              prior.notes === (data.notes ?? null) &&
              (!data.paidAt || prior.paidAt.getTime() === new Date(data.paidAt).getTime())) return prior;
          throw new ConflictException("คำขอรับชำระนี้ถูกบันทึกด้วยข้อมูลอื่นแล้ว กรุณาตรวจสอบประวัติ");
        }
      }
      if (reference) {
        const prior = await tx.payment.findFirst({ where: { invoiceId: id, reference } });
        if (prior) {
          if (prior.amount.equals(amount) && prior.method === method &&
              (data.paidAt === undefined || prior.paidAt.getTime() === new Date(data.paidAt).getTime()) &&
              (data.notes === undefined || prior.notes === data.notes)) return prior;
          throw new ConflictException("เลขอ้างอิงนี้ใช้กับใบแจ้งหนี้นี้แล้ว");
        }
      }
      if (!["SENT", "PARTIAL", "OVERDUE"].includes(invoice.status)) {
        throw new ConflictException("ใบแจ้งหนี้นี้ยังรับชำระไม่ได้");
      }
      const history = await tx.payment.aggregate({ where: { invoiceId: id }, _sum: { amount: true } });
      const received = history._sum.amount ?? new Prisma.Decimal(0);
      if (!received.equals(invoice.paid)) {
        throw new ConflictException("ยอดชำระไม่ตรงกับประวัติ กรุณาติดต่อผู้ดูแลระบบ");
      }
      const paid = received.plus(amount);
      if (paid.greaterThan(invoice.total)) throw new ConflictException("จำนวนเงินมากกว่ายอดค้างชำระ");
      const payment = await tx.payment.create({
        data: { ...data, invoiceId: id, amount, method, reference, paidAt: data.paidAt ? new Date(data.paidAt) : undefined },
      });
      await tx.invoice.update({
        where: { id }, data: { paid, status: paid.equals(invoice.total) ? "PAID" : "PARTIAL" },
      });
      return payment;
    });
  }
}
