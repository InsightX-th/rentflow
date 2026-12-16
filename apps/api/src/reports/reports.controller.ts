import { BadRequestException, Controller, Get, NotFoundException, Param, Query, Req, Res } from "@nestjs/common";
import { REPORTS } from "@rentflow/shared";
import type { Response } from "express";
import type { SessionRequest } from "../auth/session.guard";
import { reportDocument } from "../documents/report.html";
import { PrismaService } from "../prisma/prisma.service";
import { PdfService } from "../rentals/pdf.service";
import { sendPdf } from "../rentals/send-pdf";
import { dayWindow } from "../rentals/workflow";
import { ReportsService } from "./reports.service";

@Controller("reports")
export class ReportsController {
  constructor(private readonly reports: ReportsService, private readonly pdfService: PdfService, private readonly db: PrismaService) {}

  private async build(name: string, from?: string, to?: string) {
    const info = REPORTS.find(({ value }) => value === name);
    if (!info || !Object.hasOwn(this.reports.builders, name)) throw new NotFoundException("ไม่พบรายงานนี้");
    const range = dayWindow(from, to);
    if (!range) throw new BadRequestException("กรุณาเลือกช่วงวันที่");
    if (range.lte.getTime() - range.gte.getTime() > 5 * 366 * 86_400_000) throw new BadRequestException("เลือกช่วงได้ไม่เกิน 5 ปี");
    return { info, range, report: await this.reports.builders[name](range) };
  }

  @Get(":name")
  async read(@Param("name") name: string, @Query("from") from?: string, @Query("to") to?: string) {
    return (await this.build(name, from, to)).report;
  }

  @Get(":name/pdf")
  async pdf(
    @Param("name") name: string, @Req() req: SessionRequest, @Res() response: Response, @Query("from") from?: string, @Query("to") to?: string,
  ) {
    const { info, range, report } = await this.build(name, from, to);
    const company = await this.db.companyProfile.findFirst();
    sendPdf(response, `report-${name}`, await this.pdfService.render(reportDocument(company, report, info, range, req.user.name)));
  }
}
