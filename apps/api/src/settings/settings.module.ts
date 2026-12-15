import { Module } from "@nestjs/common";
import { CompanyController, RolesController } from "./settings.controller";

@Module({ controllers: [RolesController, CompanyController] })
export class SettingsModule {}
