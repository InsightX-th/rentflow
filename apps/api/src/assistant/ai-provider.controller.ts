import { Body, ConflictException, Controller, Delete, Get, Param, Patch, Post, Put, Req, UseFilters } from "@nestjs/common";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";
import type { SessionRequest } from "../auth/session.guard";
import { aiCredentials, seal } from "../common/credentials";
import { PrismaService } from "../prisma/prisma.service";
import { Text, WorkflowErrors } from "../rentals/workflow";
import { AiProviderService } from "./ai-provider.service";
import { type Connection, listModels } from "./local-model";

class HeaderDto {
  @Matches(/^[A-Za-z0-9-]{1,80}$/, { message: "ชื่อ header ใช้ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข และขีด" }) name!: string;
  /** Empty keeps the saved value. */
  @Matches(/^[\x20-\x7E]*$/, { message: "ค่า header ใช้ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข และสัญลักษณ์" }) @MaxLength(2000) value!: string;
}

class ModelDto {
  @Text() id!: string;
  @IsString() @MaxLength(200) name!: string;
  @IsOptional() @IsInt() @Min(1000) @Max(10_000_000) contextWindow!: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(1_000_000) maxOutput!: number | null;
  @IsIn(["", "low", "medium", "high"]) effort!: string;
}

class ConnectionDto {
  /** Servers on the same machine or network are the point, so "localhost", addresses and plain http are fine. */
  @IsUrl({ protocols: ["http", "https"], require_protocol: true, require_tld: false, disallow_auth: true }, { message: "URL ต้องขึ้นต้นด้วย http:// หรือ https://" })
  @MaxLength(300) baseUrl!: string;
  /** Empty keeps the saved key. */
  @Matches(/^[\x21-\x7E]*$/, { message: "คีย์ API มีตัวอักษรที่ใช้ไม่ได้" }) @MaxLength(500) apiKey!: string;
  @IsArray() @ArrayMaxSize(10) @ArrayUnique((header: HeaderDto) => header.name.toLowerCase()) @ValidateNested({ each: true }) @Type(() => HeaderDto) headers!: HeaderDto[];
}

class AiProviderDto extends ConnectionDto {
  @Text(100) name!: string;
  @IsArray() @ArrayMinSize(1, { message: "เพิ่มโมเดลอย่างน้อย 1 ตัว" }) @ArrayMaxSize(20) @ArrayUnique((model: ModelDto) => model.id, { message: "มีโมเดลซ้ำ" })
  @ValidateNested({ each: true }) @Type(() => ModelDto) models!: ModelDto[];
}

class SkillDto {
  @Text(80) name!: string;
  @Text(500) description!: string;
  @Text(20_000) content!: string;
  @IsBoolean() isActive!: boolean;
}

/** OWNER-only: "ai-provider" is not in the permission map. */
@Controller("ai-provider")
@UseFilters(WorkflowErrors)
export class AiProviderController {
  constructor(private readonly db: PrismaService, private readonly provider: AiProviderService) {}

  /** Saved secrets fill in what was left empty, but only for the server they were saved for. */
  private async withSaved({ baseUrl, apiKey, headers }: ConnectionDto): Promise<Connection> {
    const saved = await this.provider.load();
    const same = saved && new URL(saved.baseUrl).origin === new URL(baseUrl).origin ? saved : null;
    return {
      baseUrl: baseUrl.trim().replace(/\/+$/, ""), apiKey: apiKey || (same?.apiKey ?? ""),
      headers: headers.map(({ name, value }) => ({
        name, value: value || (same?.headers.find((header) => header.name.toLowerCase() === name.toLowerCase())?.value ?? ""),
      })),
    };
  }

  @Get()
  async find() {
    const provider = await this.provider.load();
    if (!provider) return { saved: false };
    const { apiKey, headers, ...visible } = provider;
    return { saved: true, ...visible, hasKey: Boolean(apiKey), headers: headers.map(({ name }) => ({ name })) };
  }

  @Put()
  async save(@Body() body: AiProviderDto, @Req() req: SessionRequest) {
    const { baseUrl, apiKey, headers } = await this.withSaved(body);
    const data = {
      name: body.name.trim(), baseUrl, ...aiCredentials({ baseUrl, apiKey, headers }, seal),
      models: body.models.map(({ id, name, contextWindow, maxOutput, effort }) => ({
        id: id.trim(), name: name.trim(), contextWindow: contextWindow ?? null, maxOutput: maxOutput ?? null, effort,
      })),
    };
    await this.db.$transaction([
      this.db.aiProvider.upsert({ where: { id: "default" }, create: data, update: data }),
      this.db.activityLog.create({ data: { userId: req.user.id, action: "UPDATE", entity: "ai_provider" } }),
    ]);
    return this.find();
  }

  @Delete()
  async remove(@Req() req: SessionRequest) {
    await this.db.$transaction([
      this.db.aiProvider.deleteMany(),
      this.db.activityLog.create({ data: { userId: req.user.id, action: "DELETE", entity: "ai_provider" } }),
    ]);
    return { saved: false };
  }

  /** Asks the server what it can run, with what is in the form. Nothing is saved. */
  @Post("models")
  async models(@Body() body: ConnectionDto) {
    return { models: await listModels(await this.withSaved(body)) };
  }

  @Get("skills")
  skills() {
    return this.db.aiSkill.findMany({ orderBy: { name: "asc" } });
  }

  @Post("skills")
  async addSkill(@Body() body: SkillDto) {
    // Every active skill's description goes out with every question, so the list stays short.
    if (await this.db.aiSkill.count() >= 50) throw new ConflictException("มี skill ได้ไม่เกิน 50 ตัว");
    return this.db.aiSkill.create({ data: { ...body, name: body.name.trim() } });
  }

  @Patch("skills/:id")
  updateSkill(@Param("id") id: string, @Body() body: SkillDto) {
    return this.db.aiSkill.update({ where: { id }, data: { ...body, name: body.name.trim() } });
  }

  @Delete("skills/:id")
  removeSkill(@Param("id") id: string) {
    return this.db.aiSkill.delete({ where: { id } });
  }
}
