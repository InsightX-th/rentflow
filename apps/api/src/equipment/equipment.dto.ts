import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { Prisma } from "@prisma/client";
import { Connect, ConnectDto, IfProvided, JsonInput, Money, Text } from "../rentals/workflow";

export class EquipmentDto {
  @IfProvided() @Text() sku?: string;
  @IfProvided() @Text() name?: string;
  @IsOptional() @IsString() @MaxLength(120)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: "slug ใช้ได้เฉพาะ a-z 0-9 และขีด - เช่น vio-l208" })
  slug?: string | null;
  @IfProvided() @Text() brand?: string;
  @IfProvided() @Text() model?: string;
  @IfProvided() @Text() category?: string;
  @IsOptional() @IsString() @MaxLength(160) subcategory?: string | null;
  @IsOptional() @IsString() @MaxLength(4000) description?: string | null;
  @IfProvided() @JsonInput() spec?: Prisma.InputJsonValue | null;
  @IfProvided() @Money(8) dailyRate?: number | string;
  @IsOptional() @Money(8) promoRate?: number | string | null;
  @IfProvided() @IsIn(["DAILY", "FLAT"]) rateType?: string;
  @IsOptional() @IsInt() @Min(0) @Max(100) conditionPercent?: number | null;
  @IsOptional() @Text() parentId?: string | null;
  @IsOptional() @Money(8) weeklyRate?: number | string | null;
  @IsOptional() @Money(8) monthlyRate?: number | string | null;
  @IsOptional() @Money(8) replacementValue?: number | string | null;
  @IsOptional() @IsString() @MaxLength(2048) imageUrl?: string | null;
  @IfProvided() @IsInt() @Min(0) @Max(2147483647) totalQty?: number;
  @IfProvided() @IsInt() @Min(0) @Max(2147483647) availableQty?: number;
  @IfProvided() @IsIn(["AVAILABLE", "RESERVED", "OUT", "MAINTENANCE", "RETIRED"]) status?: string;
  @IsOptional() @Text() supplierId?: string | null;
  @IsOptional() @Text() categoryId?: string | null;
  @Connect() supplier?: ConnectDto;
  @Connect() categoryRef?: ConnectDto;
}

/** A photo in a product save: a new upload by its position in `files`, or a saved image kept by id. */
export class PhotoRefDto {
  @IsOptional() @IsInt() @Min(0) @Max(59) file?: number;
  @IsOptional() @Text(80) image?: string;
}

/** One condition of a product: its own equipment row. */
export class ConditionDto {
  @IsOptional() @Text(80) id?: string;
  @Text() sku!: string;
  @IsInt() @Min(0) @Max(100) conditionPercent!: number;
  @IsIn(["DAILY", "FLAT"]) rateType!: string;
  @Money(8) dailyRate!: number | string;
  @IsOptional() @Money(8) promoRate?: number | string | null;
  @IsInt() @Min(0) @Max(2147483647) totalQty!: number;
  @IsOptional() @ValidateNested() @Type(() => PhotoRefDto) cover?: PhotoRefDto | null;
  @IsArray() @ArrayMaxSize(19) @ValidateNested({ each: true }) @Type(() => PhotoRefDto) gallery!: PhotoRefDto[];
}

/** A whole product saved at once: shared details and every condition. Saved photos left out of a condition are deleted. */
export class ProductDto {
  @Text() name!: string;
  @IsString() @MaxLength(120)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: "slug ใช้ได้เฉพาะ a-z 0-9 และขีด - เช่น vio-l208" })
  slug!: string;
  @Text() brand!: string;
  @Text() model!: string;
  @Text() category!: string;
  @IsOptional() @IsString() @MaxLength(160) subcategory?: string | null;
  @IsOptional() @IsString() @MaxLength(4000) description?: string | null;
  @IsOptional() spec?: unknown;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ConditionDto) conditions!: ConditionDto[];
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(80, { each: true }) removedConditionIds!: string[];
}
