import { Module } from "@nestjs/common";
import { RentalsModule } from "../rentals/rentals.module";
import { ReportsController } from "./reports.controller";
import { ReportsService } from "./reports.service";

@Module({ imports: [RentalsModule], controllers: [ReportsController], providers: [ReportsService] })
export class ReportsModule {}
