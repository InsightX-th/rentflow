import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseFilters } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { IsEmail, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { canAccess } from "../auth/permissions";
import { billingDay } from "../invoices/balance";
import type { SessionRequest } from "../auth/session.guard";
import { PrismaService } from "../prisma/prisma.service";
import { IfProvided, Money, paging, required, Text, WorkflowErrors } from "../rentals/workflow";

class CustomerDto {
  @IfProvided() @Text() name?: string;
  @IfProvided() @IsIn(["COMPANY", "PERSON"]) type?: string;
  @IsOptional() @IsString() @MaxLength(30) taxId?: string | null;
  @IsOptional() @IsString() @MaxLength(200) contact?: string | null;
  @IsOptional() @IsEmail() @MaxLength(254) email?: string | null;
  @IsOptional() @IsString() @MaxLength(50) phone?: string | null;
  @IsOptional() @IsString() @MaxLength(1000) address?: string | null;
  @IsOptional() @IsString() @MaxLength(200) province?: string | null;
  @IsOptional() @IsString() @MaxLength(100) group?: string | null;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string | null;
  @IfProvided() @IsInt() @Min(0) @Max(365) creditDays?: number;
  @IsOptional() @Money() creditLimit?: number | string | null;
  @IfProvided() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) discountPercent?: number;
}

@Controller("customers")
@UseFilters(WorkflowErrors)
export class CustomersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async findAll(@Req() req: SessionRequest, @Query("page") page?: string, @Query("pageSize") pageSize?: string,
    @Query("search") search?: string, @Query("type") type?: string, @Query("group") group?: string,
    @Query("receivables") receivables?: string,
  ) {
    const { skip, take, ...pagination } = paging(page, pageSize);
    const contains = { contains: search, mode: Prisma.QueryMode.insensitive };
    const owed = { status: { in: ["SENT", "PARTIAL", "OVERDUE"] }, total: { gt: this.prisma.invoice.fields.paid } };
    const mayReadReceivables = canAccess(req.user, "/api/invoices", "GET");
    const where: Prisma.CustomerWhereInput = {
      type, group: group?.trim() ? { equals: group.trim(), mode: "insensitive" } : undefined,
      ...(search ? { OR: [{ name: contains }, { email: contains }, { phone: contains }, { taxId: contains }] } : {}),
      invoices: !mayReadReceivables ? undefined : receivables === "yes" ? { some: owed } : receivables === "no" ? { none: owed } : undefined,
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({ where, skip, take, orderBy: [{ name: "asc" }, { id: "asc" }] }),
      this.prisma.customer.count({ where }),
    ]);
    return { items, total, ...pagination };
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.prisma.customer.findUniqueOrThrow({ where: { id } });
  }

  /** Everything on the customer page. Each part follows the viewer's own permissions. */
  @Get(":id/summary")
  async summary(@Param("id") id: string, @Req() req: SessionRequest) {
    const may = (resource: string) => canAccess(req.user, `/api/${resource}`, "GET");
    const customer = await this.prisma.customer.findUniqueOrThrow({ where: { id } });
    const [projects, quotations, invoices] = await Promise.all([
      may("projects") ? this.prisma.project.findMany({
        where: { customerId: id }, orderBy: { startDate: "desc" }, take: 100,
        select: { id: true, code: true, name: true, status: true, venue: true, startDate: true, endDate: true },
      }) : null,
      may("rentals") ? this.prisma.quotation.findMany({
        where: { customerId: id }, orderBy: { createdAt: "desc" }, take: 100,
        select: { id: true, number: true, title: true, status: true, total: true, createdAt: true, validUntil: true },
      }) : null,
      may("invoices") ? this.prisma.invoice.findMany({
        where: { customerId: id }, orderBy: { issueDate: "desc" },
        select: { id: true, number: true, status: true, total: true, paid: true, issueDate: true, dueDate: true },
      }) : null,
    ]);
    const billed = (invoices ?? []).filter((row) => !["DRAFT", "CANCELLED"].includes(row.status));
    const invoiced = billed.reduce((sum, row) => sum.plus(row.total), new Prisma.Decimal(0));
    const paid = billed.reduce((sum, row) => sum.plus(row.paid), new Prisma.Decimal(0));
    const outstanding = invoiced.minus(paid).toNumber();
    const today = billingDay();
    const overdue = billed.reduce((sum, row) => row.dueDate < today ? sum.plus(row.total).minus(row.paid) : sum, new Prisma.Decimal(0));
    const limit = Number(customer.creditLimit ?? 0);
    return {
      customer, projects, quotations, invoices: invoices && invoices.slice(0, 100),
      finance: invoices && {
        invoiced: invoiced.toNumber(), outstanding, paid: paid.toNumber(), overdue: overdue.toNumber(),
        creditUsed: limit ? Math.round(outstanding / limit * 100) : null,
      },
    };
  }

  @Post()
  create(@Body() data: CustomerDto) {
    return this.prisma.customer.create({ data: { ...data, name: required(data.name, "name") } });
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() data: CustomerDto) {
    return this.prisma.customer.update({ where: { id }, data });
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.prisma.customer.delete({ where: { id } });
  }
}
