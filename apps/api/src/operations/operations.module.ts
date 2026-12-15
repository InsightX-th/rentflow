import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { CatalogController } from "./catalog.controller";
import { BookingRequestsController, WorkspaceController } from "./workspace.controller";
import { ActivityInterceptor } from "./activity.interceptor";
import {
  ActivityController, CrewController, InspectionsController, InventoryUnitsController, MaintenanceController,
  SubrentalsController, SuppliersController, TasksController, TimeController, TransportController,
} from "./operations.controller";
import { KpiService } from "./kpi.service";
import { OperationsService } from "./operations.service";

@Module({
  controllers: [
    ActivityController, CrewController, InspectionsController, InventoryUnitsController, MaintenanceController,
    SubrentalsController, SuppliersController, TasksController, TimeController, TransportController,
    BookingRequestsController, CatalogController, WorkspaceController,
  ],
  providers: [OperationsService, KpiService, { provide: APP_INTERCEPTOR, useClass: ActivityInterceptor }],
})
export class OperationsModule {}
