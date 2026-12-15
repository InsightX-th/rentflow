import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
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

export const warehouseStages = ["BOOKED", "PICKING", "PACKED", "LOADED", "OUT", "RETURNED", "INSPECTED", "READY"] as const;

export class WarehouseStageDto {
  @IsIn(warehouseStages) stage!: (typeof warehouseStages)[number];
}
