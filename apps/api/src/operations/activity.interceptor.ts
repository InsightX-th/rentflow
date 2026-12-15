import { type CallHandler, type ExecutionContext, Injectable, Logger, type NestInterceptor } from "@nestjs/common";
import { mergeMap } from "rxjs";
import type { SessionRequest } from "../auth/session.guard";
import { PrismaService } from "../prisma/prisma.service";

const auditedResources = new Set([
  "customers", "equipment", "catalog", "projects", "inventory", "invoices", "rentals", "suppliers",
  "booking-requests", "tasks", "subrentals", "maintenance", "inspections", "team", "transport", "time",
]);

const actions: Readonly<Record<string, string>> = { POST: "CREATE", PATCH: "UPDATE", PUT: "UPDATE", DELETE: "DELETE" };

@Injectable()
export class ActivityInterceptor implements NestInterceptor {
  private readonly logger = new Logger(ActivityInterceptor.name);

  constructor(private readonly db: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler<unknown>) {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    const action = actions[request.method];
    const resource = request.originalUrl.split(/[/?]/)[2];
    if (!action || !request.user || !auditedResources.has(resource)) return next.handle();

    return next.handle().pipe(mergeMap(async (response: unknown) => {
      const id = response && typeof response === "object" && "id" in response && typeof response.id === "string" ? response.id : undefined;
      try {
        await this.db.activityLog.create({ data: { userId: request.user.id, action, entity: resource, entityId: id } });
      } catch {
        this.logger.error(`Could not record activity for ${resource}`);
      }
      return response;
    }));
  }
}
