import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";
import { CleanTextGuard } from "./common/clean-text.guard";
import { ClientThrottlerGuard } from "./common/client-throttler.guard";
import { PrismaModule } from "./prisma/prisma.module";
import { AuthModule } from "./auth/auth.module";
import { SessionGuard } from "./auth/session.guard";
import { UsersModule } from "./users/users.module";
import { EquipmentModule } from "./equipment/equipment.module";
import { ProjectsModule } from "./projects/projects.module";
import { InventoryModule } from "./inventory/inventory.module";
import { InvoicesModule } from "./invoices/invoices.module";
import { DashboardModule } from "./dashboard/dashboard.module";
import { CustomersModule } from "./customers/customers.module";
import { RentalsModule } from "./rentals/rentals.module";
import { SettingsModule } from "./settings/settings.module";
import { AssistantModule } from "./assistant/assistant.module";
import { ReportsModule } from "./reports/reports.module";
import { OperationsModule } from "./operations/operations.module";
import { OAuthModule } from "./oauth/oauth.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: "../../.env" }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    PrismaModule,
    AuthModule,
    UsersModule,
    EquipmentModule,
    ProjectsModule,
    InventoryModule,
    InvoicesModule,
    DashboardModule,
    CustomersModule,
    RentalsModule,
    OperationsModule,
    SettingsModule,
    ReportsModule,
    AssistantModule,
    OAuthModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ClientThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: SessionGuard,
    },
    {
      provide: APP_GUARD,
      useClass: CleanTextGuard,
    },
  ],
})
export class AppModule {}