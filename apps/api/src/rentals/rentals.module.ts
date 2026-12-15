import { Module } from "@nestjs/common";
import { ContractsController, QuotationsController } from "./rental-documents.controller";
import { PdfService } from "./pdf.service";
import { RentalsController } from "./rentals.controller";

@Module({ controllers: [QuotationsController, ContractsController, RentalsController], providers: [PdfService], exports: [PdfService] })
export class RentalsModule {}
