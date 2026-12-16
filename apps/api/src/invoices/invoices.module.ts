import { Module } from "@nestjs/common";
import { RentalsModule } from "../rentals/rentals.module";
import { InvoicesController } from "./invoices.controller";
import { ProjectFinanceController } from "./project-finance.controller";

@Module({
  imports: [RentalsModule],
  // First, so "project" and "expenses" are not read as invoice ids.
  controllers: [ProjectFinanceController, InvoicesController],
})
export class InvoicesModule {}