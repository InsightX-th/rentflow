import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { Prisma } from "@prisma/client";
import { Connect, ConnectDto, IfProvided, JsonInput, Money, Text } from "../rentals/workflow";

export class EquipmentDto {
  @IfProvided() @Text() sku?: string;
  @IfProvided() @Text() name?: string;
  @IfProvided() @Text() brand?: string;
  @IfProvided() @Text() model?: string;
  @IfProvided() @Text() category?: string;
  @IsOptional() @IsString() @MaxLength(4000) description?: string | null;
  @IfProvided() @JsonInput() spec?: Prisma.InputJsonValue | null;
  @IfProvided() @Money(8) dailyRate?: number | string;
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
