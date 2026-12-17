import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Param, Patch, Post, UseFilters } from "@nestjs/common";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import { PrismaService } from "../prisma/prisma.service";
import { WorkflowErrors } from "../rentals/workflow";
import { cleanName } from "./operations.service";

class CategoryInput {
  @IsString() @MinLength(1) @MaxLength(160) name!: string;
  @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(80) slug!: string;
}

class KitItemInput {
  @IsString() @MinLength(1) @MaxLength(80) equipmentId!: string;
  @IsInt() @Min(1) @Max(100000) quantity!: number;
}

class KitInput {
  @IsString() @MinLength(1) @MaxLength(160) name!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string | null;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => KitItemInput)
  items!: KitItemInput[];
}

const includeKit = { items: { include: { equipment: { select: { id: true, sku: true, name: true, dailyRate: true, promoRate: true, rateType: true, availableQty: true } } } } } as const;

@Controller("catalog")
@UseFilters(WorkflowErrors)
export class CatalogController {
  constructor(private readonly db: PrismaService) {}

  @Get("categories")
  categories() {
    return this.db.category.findMany({
      select: { id: true, name: true, slug: true }, orderBy: [{ name: "asc" }, { id: "asc" }],
    });
  }

  @Post("categories")
  createCategory(@Body() body: CategoryInput) {
    return this.db.category.create({ data: { ...body, name: cleanName(body.name) } });
  }

  @Patch("categories/:id")
  renameCategory(@Param("id") id: string, @Body() body: CategoryInput) {
    return this.db.$transaction(async (tx) => {
      const current = await tx.category.findUniqueOrThrow({ where: { id }, select: { slug: true } });
      const category = await tx.category.update({ where: { id }, data: { ...body, name: cleanName(body.name) } });
      if (current.slug !== body.slug) {
        await tx.equipment.updateMany({ where: { OR: [{ categoryId: id }, { category: current.slug }] }, data: { category: body.slug } });
      }
      return category;
    });
  }

  /** Only an unused category can go, so no equipment is left pointing at a missing one. */
  @Delete("categories/:id")
  deleteCategory(@Param("id") id: string) {
    return this.db.$transaction(async (tx) => {
      const current = await tx.category.findUniqueOrThrow({ where: { id }, select: { id: true, slug: true } });
      const used = await tx.equipment.count({ where: { OR: [{ categoryId: id }, { category: current.slug }] } });
      if (used) throw new ConflictException(`ลบหมวดไม่ได้ ยังมีอุปกรณ์ในหมวดนี้ ${used} รุ่น`);
      await tx.category.delete({ where: { id } });
      return { id };
    });
  }

  @Get("kits")
  kits() {
    return this.db.equipmentKit.findMany({ include: includeKit, orderBy: { name: "asc" } });
  }

  private kitFields(body: KitInput) {
    if (new Set(body.items.map(item => item.equipmentId)).size !== body.items.length) {
      throw new BadRequestException("กรุณารวมจำนวนอุปกรณ์รุ่นเดียวกันไว้ในแถวเดียว");
    }
    return { name: cleanName(body.name), description: body.description };
  }

  @Post("kits")
  createKit(@Body() body: KitInput) {
    return this.db.equipmentKit.create({ data: { ...this.kitFields(body), items: { createMany: { data: body.items } } }, include: includeKit });
  }

  @Patch("kits/:id")
  updateKit(@Param("id") id: string, @Body() body: KitInput) {
    return this.db.equipmentKit.update({
      where: { id }, data: { ...this.kitFields(body), items: { deleteMany: {}, createMany: { data: body.items } } }, include: includeKit,
    });
  }
}
