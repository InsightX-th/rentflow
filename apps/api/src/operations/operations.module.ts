import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { CatalogController } from "./catalog.controller";
import { WorkspaceController } from "./workspace.controller";
import { ActivityInterceptor } from "./activity.interceptor";
import {
  ActivityController, CrewController, InspectionsController, InventoryUnitsController, MaintenanceController,
  SubrentalsController, SuppliersController, TasksController, TimeController, TransportController,
} from "./operations.controller";
import { AlertsService } from "./alerts.service";
import { MailSettingsController, MyMailController } from "../mail/mail.controller";
import { MailService } from "../mail/mail.service";
import { KpiService } from "./kpi.service";
import { OperationsService } from "./operations.service";

@Module({
  controllers: [
    ActivityController, CrewController, InspectionsController, InventoryUnitsController, MaintenanceController,
    SubrentalsController, SuppliersController, TasksController, TimeController, TransportController,
    CatalogController, WorkspaceController, MailSettingsController, MyMailController,
  ],
  providers: [OperationsService, KpiService, AlertsService, MailService, { provide: APP_INTERCEPTOR, useClass: ActivityInterceptor }],
})
export class OperationsModule {}
