import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseFilters } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { IsEmail, IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { canAccess, isRole } from "../auth/permissions";
import type { SessionRequest } from "../auth/session.guard";
import { PrismaService } from "../prisma/prisma.service";
import { IfProvided, paging, required, Text, WorkflowErrors } from "../rentals/workflow";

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
    const mayReadReceivables = isRole(req.user.role) && canAccess(req.user.role, "/api/invoices", "GET");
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
