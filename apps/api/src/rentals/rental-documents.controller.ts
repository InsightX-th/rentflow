import { Body, ConflictException, Controller, ForbiddenException, Get, Param, Patch, Post, Query, Req, Res, UseFilters } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { IsIn, IsOptional, IsString, IsUrl, MaxLength } from "class-validator";
import type { Response } from "express";
import type { SessionRequest } from "../auth/session.guard";
import { PrismaService } from "../prisma/prisma.service";
import { contractHtml, PdfService, quotationHtml } from "./pdf.service";
import {
  DateInput, dates, IfProvided, JsonInput, lockRow, Money, paging, prismaJson,
  projectCustomer, required, Text, WorkflowErrors,
} from "./workflow";

class DocumentDto {
  @IfProvided() @Text() number?: string;
  @IfProvided() @Text() title?: string;
  @IfProvided() @Money() total?: number | string;
}

class QuotationDto extends DocumentDto {
  @IsOptional() @Text() projectId?: string | null;
  @IfProvided() @Text() customerId?: string;
  @IfProvided() @IsIn(["DRAFT", "SENT", "ACCEPTED", "REJECTED", "EXPIRED"]) status?: string;
  @IsOptional() @DateInput() validUntil?: string | null;
  @IfProvided() @JsonInput() items?: Prisma.InputJsonValue | null;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string | null;
}

class ContractDto extends DocumentDto {
  @IfProvided() @Text() projectId?: string;
  @IfProvided() @IsIn(["DRAFT", "ACTIVE", "COMPLETED", "TERMINATED"]) status?: string;
  @IfProvided() @DateInput() startDate?: string;
  @IfProvided() @DateInput() endDate?: string;
  @IsOptional() @IsString() @MaxLength(16000) terms?: string | null;
  @IfProvided() @Money() deposit?: number | string;
  @IfProvided() @Money() securityDeposit?: number | string;
  @IsOptional() @IsUrl({ protocols: ["http", "https"], require_protocol: true }) @MaxLength(2048) fileUrl?: string | null;
}

class ContractAcceptanceDto {
  @Text(160) acceptedBy!: string;
}

const quotationFields = ({ items, validUntil, ...fields }: QuotationDto) => {
  return { ...fields, items: prismaJson(items), validUntil: validUntil ? new Date(validUntil) : validUntil };
};

const quotationTransitions: Readonly<Record<string, readonly string[]>> = {
  DRAFT: ["SENT"], SENT: ["ACCEPTED", "REJECTED", "EXPIRED"],
};
const contractTransitions: Readonly<Record<string, readonly string[]>> = {
  DRAFT: ["ACTIVE", "TERMINATED"], ACTIVE: ["COMPLETED", "TERMINATED"],
};
const includeProject = { id: true, code: true, name: true } satisfies Prisma.ProjectSelect;

const safeFilename = (value: string): string => {
  return value.replace(/[^A-Za-z0-9._-]/g, "-").slice(0, 80) || "document";
};

const checkDocumentStatus = (
  current: string, next: string | undefined, transitions: Readonly<Record<string, readonly string[]>>,
) => {
  if (next !== undefined && next !== current && !transitions[current]?.includes(next)) {
    throw new ConflictException("Invalid document status transition");
  }
};

@Controller("rentals/quotations")
@UseFilters(WorkflowErrors)
export class QuotationsController {
  constructor(private readonly prisma: PrismaService, private readonly pdfService: PdfService) {}

  @Get()
  async findAll(
    @Query("page") page?: string, @Query("pageSize") pageSize?: string, @Query("projectId") projectId?: string,
    @Query("customerId") customerId?: string, @Query("status") status?: string, @Query("search") search?: string,
  ) {
    const { skip, take, ...pagination } = paging(page, pageSize);
    const contains = { contains: search, mode: Prisma.QueryMode.insensitive };
    const where = { projectId, customerId, status, ...(search ? { OR: [{ number: contains }, { title: contains }] } : {}) };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.quotation.findMany({
        where, take, skip, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        include: { project: { select: includeProject }, customer: { select: { id: true, name: true } } },
      }),
      this.prisma.quotation.count({ where }),
    ]);
    return { items, total, ...pagination };
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.prisma.quotation.findUniqueOrThrow({
      where: { id }, include: { project: { select: includeProject }, customer: { select: { id: true, name: true } } },
    });
  }

  @Get(":id/pdf")
  async pdf(@Param("id") id: string, @Res() response: Response) {
    const quotation = await this.prisma.quotation.findUniqueOrThrow({
      where: { id },
      include: { project: { select: includeProject }, customer: { select: { id: true, name: true } } },
    });
    const buffer = await this.pdfService.render(quotationHtml(quotation));
    response.setHeader("Content-Type", "application/pdf");
    response.setHeader("Content-Disposition", `attachment; filename="quotation-${safeFilename(quotation.number)}.pdf"`);
    response.send(buffer);
  }

  @Post()
  create(@Body() body: QuotationDto) {
    const data = quotationFields(body);
    checkDocumentStatus("DRAFT", data.status, quotationTransitions);
    return this.prisma.$transaction(async (tx) => {
      const customerId = required(data.customerId, "customerId");
      await projectCustomer(tx, data.projectId, customerId);
      return tx.quotation.create({
        data: {
          ...data, customerId, number: required(data.number, "number"),
          title: required(data.title, "title"), total: required(data.total, "total"),
        },
      });
    });
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() body: QuotationDto) {
    const data = quotationFields(body);
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "quotations", id);
      const current = await tx.quotation.findUniqueOrThrow({ where: { id } });
      checkDocumentStatus(current.status, data.status, quotationTransitions);
      const immutable = [data.number, data.title, data.projectId, data.customerId, data.total, data.validUntil, data.items];
      if (current.status !== "DRAFT" && immutable.some((value) => value !== undefined)) {
        throw new ConflictException("Quotation details can only change while DRAFT");
      }
      if (data.customerId !== undefined || data.projectId !== undefined) {
        await projectCustomer(tx, data.projectId === undefined ? current.projectId : data.projectId, data.customerId ?? current.customerId);
      }
      return tx.quotation.update({ where: { id }, data });
    });
  }
}

@Controller("rentals/contracts")
@UseFilters(WorkflowErrors)
export class ContractsController {
  constructor(private readonly prisma: PrismaService, private readonly pdfService: PdfService) {}

  @Get()
  async findAll(
    @Query("page") page?: string, @Query("pageSize") pageSize?: string, @Query("projectId") projectId?: string,
    @Query("status") status?: string, @Query("search") search?: string,
  ) {
    const { skip, take, ...pagination } = paging(page, pageSize);
    const contains = { contains: search, mode: Prisma.QueryMode.insensitive };
    const where = { projectId, status, ...(search ? { OR: [{ number: contains }, { title: contains }] } : {}) };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.contract.findMany({
        where, take, skip, orderBy: [{ createdAt: "desc" }, { id: "asc" }], include: { project: { select: includeProject } },
      }),
      this.prisma.contract.count({ where }),
    ]);
    return { items, total, ...pagination };
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.prisma.contract.findUniqueOrThrow({ where: { id }, include: { project: { select: includeProject } } });
  }

  @Get(":id/pdf")
  async pdf(@Param("id") id: string, @Res() response: Response) {
    const contract = await this.prisma.contract.findUniqueOrThrow({
      where: { id },
      include: { project: { select: includeProject } },
    });
    const buffer = await this.pdfService.render(contractHtml(contract));
    response.setHeader("Content-Type", "application/pdf");
    response.setHeader("Content-Disposition", `attachment; filename="contract-${safeFilename(contract.number)}.pdf"`);
    response.send(buffer);
  }

  @Post()
  create(@Body() data: ContractDto) {
    checkDocumentStatus("DRAFT", data.status, { DRAFT: ["ACTIVE"] });
    return this.prisma.contract.create({
      data: {
        ...data, ...dates(required(data.startDate, "startDate"), required(data.endDate, "endDate")),
        projectId: required(data.projectId, "projectId"), number: required(data.number, "number"),
        title: required(data.title, "title"), total: required(data.total, "total"),
      },
    });
  }

  @Post(":id/acceptance")
  recordAcceptance(@Param("id") id: string, @Body() body: ContractAcceptanceDto, @Req() req: SessionRequest) {
    if (!["OWNER", "PROJECT_MANAGER", "SALES"].includes(req.user.role)) throw new ForbiddenException();
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "contracts", id);
      const current = await tx.contract.findUniqueOrThrow({ where: { id } });
      if (current.status !== "ACTIVE" || current.acceptedAt) {
        throw new ConflictException("ต้องเป็นสัญญาที่มีผลและยังไม่บันทึกการยอมรับ");
      }
      return tx.contract.update({
        where: { id },
        data: { acceptedBy: body.acceptedBy.trim(), acceptedAt: new Date(), acceptanceRecordedById: req.user.id },
      });
    });
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() data: ContractDto) {
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "contracts", id);
      const current = await tx.contract.findUniqueOrThrow({ where: { id } });
      checkDocumentStatus(current.status, data.status, contractTransitions);
      const immutable = [data.number, data.title, data.projectId, data.total, data.startDate, data.endDate, data.terms, data.deposit, data.securityDeposit];
      if (current.status !== "DRAFT" && immutable.some((value) => value !== undefined)) {
        throw new ConflictException("Contract details can only change while DRAFT");
      }
      const period = dates(data.startDate ?? current.startDate, data.endDate ?? current.endDate);
      return tx.contract.update({ where: { id }, data: { ...data, ...period } });
    });
  }
}
