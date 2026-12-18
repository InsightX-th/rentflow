import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Param, Patch, Post, Query, Req, Res, UseFilters } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { IsIn, IsInt, IsOptional, IsString, IsUrl, Max, MaxLength, Min } from "class-validator";
import type { Response } from "express";
import type { SessionRequest } from "../auth/session.guard";
import { PrismaService } from "../prisma/prisma.service";
import { quotationAmounts } from "@rentflow/shared";
import { contractDocument, documentCustomer, pricedLines, quotationDocument } from "../documents/document-data";
import { PdfService } from "./pdf.service";
import { sendPdf } from "./send-pdf";
import { projectPricing } from "../projects/pricing";
import {
  advanceProject, DateInput, dates, documentSeries, IfProvided, JsonInput, lockRow, Money, nextNumber, paging, prismaJson,
  projectCustomer, required, Text, WorkflowErrors, dayWindow, overlapping,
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
  @IfProvided() @Money() discount?: number | string;
  @IfProvided() @Money() shippingFee?: number | string;
  @IfProvided() @IsInt() @Min(0) @Max(100) depositPercent?: number;
  @IsOptional() @IsString() @MaxLength(120) shippingMethod?: string | null;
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

/** The API works out the total itself whenever the lines are priced; a total sent by the client is only a fallback. */
const quotationTotal = (quotation: { items?: unknown; discount?: Prisma.Decimal.Value; shippingFee?: Prisma.Decimal.Value; depositPercent?: number }) => {
  const lines = pricedLines(quotation.items);
  if (!lines) return undefined;
  const { withVat, price, extraDiscount } = quotationAmounts(lines, {
    discount: Number(quotation.discount ?? 0), shippingFee: Number(quotation.shippingFee ?? 0), depositPercent: quotation.depositPercent ?? 0,
  });
  if (extraDiscount > price) throw new BadRequestException("ส่วนลดเพิ่มเติมมากกว่าราคาสินค้า");
  if (withVat > 999_999_999_999) throw new BadRequestException("ยอดรวมสูงเกินไป");
  return new Prisma.Decimal(withVat).div(100);
};

const quotationTransitions: Readonly<Record<string, readonly string[]>> = {
  DRAFT: ["SENT"], SENT: ["ACCEPTED", "REJECTED", "EXPIRED"],
};
const contractTransitions: Readonly<Record<string, readonly string[]>> = {
  DRAFT: ["ACTIVE", "TERMINATED"], ACTIVE: ["COMPLETED", "TERMINATED"],
};
const includeProject = { id: true, code: true, name: true } satisfies Prisma.ProjectSelect;

const checkDocumentStatus = (
  current: string, next: string | undefined, transitions: Readonly<Record<string, readonly string[]>>,
) => {
  if (next !== undefined && next !== current && !transitions[current]?.includes(next)) {
    throw new ConflictException("เปลี่ยนสถานะเอกสารแบบนี้ไม่ได้");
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
    @Query("from") from?: string, @Query("to") to?: string,
  ) {
    const { skip, take, ...pagination } = paging(page, pageSize);
    const contains = { contains: search, mode: Prisma.QueryMode.insensitive };
    const where = { projectId, customerId, status, createdAt: dayWindow(from, to), ...(search ? { OR: [{ number: contains }, { title: contains }] } : {}) };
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
  async pdf(@Param("id") id: string, @Req() req: SessionRequest, @Res() response: Response) {
    const quotation = await this.prisma.quotation.findUniqueOrThrow({
      where: { id },
      include: { project: true, customer: true },
    });
    const company = await this.prisma.companyProfile.findFirst();
    const customer = documentCustomer(quotation.customer, req.user);
    sendPdf(response, `quotation-${quotation.number}`, await this.pdfService.render(quotationDocument(company, { ...quotation, customer })));
  }

  @Post()
  create(@Body() body: QuotationDto) {
    const data = quotationFields(body);
    checkDocumentStatus("DRAFT", data.status, quotationTransitions);
    return this.prisma.$transaction(async (tx) => {
      const customerId = required(data.customerId, "customerId");
      await projectCustomer(tx, data.projectId, customerId);
      if (data.status === "SENT") await advanceProject(tx, data.projectId, "QUOTED");
      return tx.quotation.create({
        data: {
          ...data, customerId, number: required(data.number, "number"),
          title: required(data.title, "title"), total: required(quotationTotal(body) ?? data.total, "total"),
        },
      });
    });
  }

  /** Drafts a quotation with everything booked for the project, priced by the multi-day rules and the customer's discount. */
  @Post("from-project/:projectId")
  fromProject(@Param("projectId") projectId: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "projects", projectId);
      const project = await tx.project.findUniqueOrThrow({ where: { id: projectId } });
      const { lines, total } = await projectPricing(tx, projectId);
      if (!lines.length) throw new ConflictException("โปรเจกต์นี้ยังไม่มีอุปกรณ์ที่จอง");
      const used = await tx.quotation.findMany({ where: { number: { startsWith: documentSeries("QT") } }, select: { number: true } });
      return tx.quotation.create({ data: {
        number: nextNumber("QT", used), projectId, customerId: project.customerId, title: project.name, total,
        validUntil: new Date(Date.now() + 15 * 86_400_000),
        items: lines.map(({ name, sku, days, rateType, quantity, unitPrice, discountPercent }) => ({
          description: rateType === "FLAT" ? `${name} (เหมาจ่าย ${days} วัน)` : `${name} (${days} วัน)`, detail: sku, quantity, unitPrice, discountPercent,
        })),
      } });
    });
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() body: QuotationDto) {
    const data = quotationFields(body);
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "quotations", id);
      const current = await tx.quotation.findUniqueOrThrow({ where: { id } });
      checkDocumentStatus(current.status, data.status, quotationTransitions);
      const immutable = [data.number, data.title, data.projectId, data.customerId, data.total, data.validUntil, data.items,
        data.discount, data.shippingFee, data.depositPercent, data.shippingMethod];
      if (current.status !== "DRAFT" && immutable.some((value) => value !== undefined)) {
        throw new ConflictException("แก้รายละเอียดใบเสนอราคาได้เฉพาะฉบับร่าง");
      }
      if (data.customerId !== undefined || data.projectId !== undefined) {
        await projectCustomer(tx, data.projectId === undefined ? current.projectId : data.projectId, data.customerId ?? current.customerId);
      }
      const priceChanged = [body.items, body.discount, body.shippingFee, body.total].some((value) => value !== undefined);
      const total = priceChanged ? quotationTotal({
        items: body.items === undefined ? current.items : body.items, discount: body.discount ?? current.discount,
        shippingFee: body.shippingFee ?? current.shippingFee,
      }) ?? data.total : undefined;
      if (data.status === "SENT") await advanceProject(tx, current.projectId, "QUOTED");
      if (data.status === "ACCEPTED") await advanceProject(tx, current.projectId, "CONFIRMED");
      return tx.quotation.update({ where: { id }, data: { ...data, total } });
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
    @Query("from") from?: string, @Query("to") to?: string,
  ) {
    const { skip, take, ...pagination } = paging(page, pageSize);
    const contains = { contains: search, mode: Prisma.QueryMode.insensitive };
    const where = { projectId, status, ...overlapping(dayWindow(from, to)), ...(search ? { OR: [{ number: contains }, { title: contains }] } : {}) };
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
  async pdf(@Param("id") id: string, @Req() req: SessionRequest, @Res() response: Response) {
    const contract = await this.prisma.contract.findUniqueOrThrow({
      where: { id },
      include: { project: { include: { customer: true } } },
    });
    const company = await this.prisma.companyProfile.findFirst();
    const project = { ...contract.project, customer: documentCustomer(contract.project.customer, req.user) };
    sendPdf(response, `contract-${contract.number}`, await this.pdfService.render(contractDocument(company, { ...contract, project })));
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
        throw new ConflictException("แก้รายละเอียดสัญญาได้เฉพาะฉบับร่าง");
      }
      const period = dates(data.startDate ?? current.startDate, data.endDate ?? current.endDate);
      return tx.contract.update({ where: { id }, data: { ...data, ...period } });
    });
  }
}
