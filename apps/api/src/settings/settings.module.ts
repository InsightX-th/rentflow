import { Module } from "@nestjs/common";
import { CompanyController, RolesController } from "./settings.controller";
import { LogRetentionService } from "./log-retention.service";

@Module({ controllers: [RolesController, CompanyController], providers: [LogRetentionService] })
export class SettingsModule {}
