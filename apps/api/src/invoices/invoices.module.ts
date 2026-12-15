import { Module } from "@nestjs/common";
import { RentalsModule } from "../rentals/rentals.module";
import { InvoicesController } from "./invoices.controller";

@Module({
  imports: [RentalsModule],
  controllers: [InvoicesController],
})
export class InvoicesModule {}