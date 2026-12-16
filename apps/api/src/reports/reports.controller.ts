import { BadRequestException, Controller, Get, NotFoundException, Param, Query } from "@nestjs/common";
import { dayWindow } from "../rentals/workflow";
import { ReportsService } from "./reports.service";

@Controller("reports")
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get(":name")
  read(@Param("name") name: string, @Query("from") from?: string, @Query("to") to?: string) {
    if (!Object.hasOwn(this.reports.builders, name)) throw new NotFoundException("ไม่พบรายงานนี้");
    const range = dayWindow(from, to);
    if (!range) throw new BadRequestException("กรุณาเลือกช่วงวันที่");
    if (range.lte.getTime() - range.gte.getTime() > 5 * 366 * 86_400_000) throw new BadRequestException("เลือกช่วงได้ไม่เกิน 5 ปี");
    return this.reports.builders[name](range);
  }
}
