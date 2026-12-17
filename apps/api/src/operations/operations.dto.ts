import { IsEmail, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from "class-validator";
import { DateInput, IfProvided, Money } from "../rentals/workflow";

export class SupplierInput {
  @IsString() @MinLength(1) @MaxLength(160) name!: string;
  @IsOptional() @IsString() @MaxLength(160) contact?: string | null;
  @IsOptional() @IsEmail() @MaxLength(254) email?: string | null;
  @IsOptional() @IsString() @MaxLength(50) phone?: string | null;
  @IsOptional() @IsString() @MaxLength(500) address?: string | null;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string | null;
}

export class TaskInput {
  @IsString() @MinLength(1) @MaxLength(160) title!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string | null;
  @IsIn(["OPEN", "IN_PROGRESS", "DONE"]) status!: string;
  @IfProvided() @IsIn(["LOW", "NORMAL", "HIGH"]) priority?: string;
  @IsOptional() @IsString() @MaxLength(80) projectId?: string | null;
  @IsOptional() @DateInput() dueAt?: string | null;
  @IsOptional() @IsString() @MaxLength(80) assigneeId?: string | null;
}

export class SubrentalInput {
  @IsOptional() @IsString() @MaxLength(80) supplierId?: string | null;
  @IsOptional() @IsString() @MaxLength(80) projectId?: string | null;
  @IsString() @MinLength(1) @MaxLength(160) equipmentName!: string;
  @IsInt() @Min(1) @Max(100000) qty!: number;
  @Money() rate!: number | string;
  @DateInput() startDate!: string;
  @DateInput() endDate!: string;
  @IsIn(["ACTIVE", "RETURNED", "CANCELLED"]) status!: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
}

export class EquipmentReferenceInput {
  @IsString() @MinLength(1) @MaxLength(80) equipmentId!: string;
  @IsOptional() @IsString() @MaxLength(80) unitId?: string | null;
}

export class MaintenanceInput extends EquipmentReferenceInput {
  @IsIn(["PREVENTIVE", "REPAIR", "CALIBRATION"]) type!: string;
  @IsIn(["OPEN", "IN_PROGRESS", "DONE"]) status!: string;
  @IsString() @MinLength(1) @MaxLength(2000) description!: string;
  @IsOptional() @Money() cost?: number | string | null;
}

export class InspectionInput extends EquipmentReferenceInput {
  @IsIn(["OUT", "IN", "PERIODIC"]) type!: string;
  @IsIn(["PASS", "FAIL", "NOTE"]) result!: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
}

export class CrewInput {
  @IsString() @MinLength(1) @MaxLength(80) projectId!: string;
  @IsString() @MinLength(1) @MaxLength(80) userId!: string;
  @IsIn(["CREW", "DRIVER", "TECHNICIAN"]) role!: string;
  @IfProvided() @IsIn(["PENDING", "ACCEPTED", "DECLINED"]) status?: string;
  @IsOptional() @Money(8) dailyRate?: number | string | null;
  @DateInput() startDate!: string;
  @DateInput() endDate!: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
}

export class VehicleInput {
  @IsString() @MinLength(1) @MaxLength(30) plate!: string;
  @IsString() @MinLength(1) @MaxLength(160) name!: string;
  @IsIn(["TRUCK", "VAN", "CAR", "OTHER"]) type!: string;
  @IsOptional() @IsString() @MaxLength(80) capacity?: string | null;
}

export class TripInput {
  @IsString() @MinLength(1) @MaxLength(80) vehicleId!: string;
  @IsOptional() @IsString() @MaxLength(80) projectId?: string | null;
  @IsIn(["DELIVERY", "RETURN"]) type!: string;
  @DateInput() scheduledAt!: string;
  @IsString() @MinLength(1) @MaxLength(400) from!: string;
  @IsString() @MinLength(1) @MaxLength(400) to!: string;
  @IsIn(["SCHEDULED", "IN_PROGRESS", "DONE", "CANCELLED"]) status!: string;
  @IsOptional() @IsInt() @Min(0) @Max(100000) distanceKm?: number | null;
  @IsOptional() @Money(8) cost?: number | string | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
}

export class ClockInput {
  @IsOptional() @IsString() @MaxLength(80) projectId?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
}

export class UnitCodesInput {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(160) qrCode?: string | null;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(160) rfidTag?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(100) conditionPercent?: number | null;
}

export class RegisterUnitInput extends UnitCodesInput {
  @IsString() @MinLength(1) @MaxLength(80) equipmentId!: string;
  @IsString() @MinLength(1) @MaxLength(80) warehouseId!: string;
  @IsString() @MinLength(1) @MaxLength(160) serialNumber!: string;
}

export class GenerateCodesInput {
  @IsString() @MinLength(1) @MaxLength(80) equipmentId!: string;
}
