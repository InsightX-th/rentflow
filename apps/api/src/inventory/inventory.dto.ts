import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, Matches, MaxLength, Min } from "class-validator";
import { Connect, ConnectDto, IfProvided, Text } from "../rentals/workflow";

export class StockMoveDto {
  @IsIn(["IN", "OUT", "TRANSFER", "ADJUST"]) type: string;
  @Text() equipmentId: string;
  @IsOptional() @Text() unitId?: string | null;
  @IfProvided() @Text() warehouseId?: string;
  @Connect() warehouse?: ConnectDto;
  @IfProvided() @IsInt() @Min(-2147483647) @Max(2147483647) qty?: number;
  @IsOptional() @Text() projectId?: string | null;
  @IsOptional() @Text() reference?: string | null;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string | null;
}

export class WarehouseDto {
  @Text(120) name!: string;
  /** Printed inside unit codes, so only what a barcode scanner reads. */
  @Matches(/^[A-Za-z0-9-]{1,20}$/, { message: "รหัสคลังใช้ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข และขีด" }) code!: string;
  @IsOptional() @IsString() @MaxLength(500) location?: string | null;
  @IsOptional() @IsString() @MaxLength(100) province?: string | null;
  @IsOptional() @IsString() @MaxLength(120) manager?: string | null;
  @IsOptional() @IsString() @MaxLength(50) phone?: string | null;
  @IsBoolean() isActive!: boolean;
}

export const warehouseStages = ["BOOKED", "PICKING", "PACKED", "LOADED", "OUT", "RETURNED", "INSPECTED", "READY"] as const;

export class WarehouseStageDto {
  @IsIn(warehouseStages) stage!: (typeof warehouseStages)[number];
}
