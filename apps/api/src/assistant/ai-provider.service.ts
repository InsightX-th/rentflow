import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { aiCredentials, unseal } from "../common/credentials";
import type { Connection, ModelSettings } from "./local-model";

type Provider = Connection & { name: string; models: ModelSettings[] };

@Injectable()
export class AiProviderService {
  constructor(private readonly db: PrismaService) {}

  /** Includes the secrets: for use inside the API only. */
  async load(): Promise<Provider | null> {
    const row = await this.db.aiProvider.findUnique({ where: { id: "default" } });
    // Both lists were validated by AiProviderDto before they were stored.
    return row && {
      name: row.name, baseUrl: row.baseUrl,
      models: row.models as unknown as ModelSettings[],
      ...aiCredentials({ ...row, headers: row.headers as unknown as Connection["headers"] }, unseal),
    };
  }

  skills() {
    return this.db.aiSkill.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { name: true, description: true, content: true } });
  }
}
