import { applyDecorators } from "@nestjs/common";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested } from "class-validator";
import { configurableResources, permissionLevels } from "../auth/permissions";

const filled = (_object: object, value: unknown) => value !== "";

export class PermissionDto {
  @IsIn(configurableResources.map(({ resource }) => resource)) resource!: string;
  @IsIn(permissionLevels) level!: string;
}

export class RolePermissionsDto {
  @IsArray() @ArrayMaxSize(configurableResources.length) @ValidateNested({ each: true }) @Type(() => PermissionDto)
  permissions!: PermissionDto[];
}

/** The PDF template writes these values into an <img src>, so only base64 image data URIs are accepted.
 * SVG is safe there: inside <img> it can neither run scripts nor load other files. */
const LogoImage = (max: number) => applyDecorators(
  IsOptional(), MaxLength(max, { message: "โลโก้ใหญ่เกินไป" }),
  Matches(/^data:image\/(?:png|jpeg|webp|avif|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/, { message: "โลโก้ต้องเป็นไฟล์ PNG, JPEG, WebP, AVIF หรือ SVG" }),
);

export class BankDto {
  @IsString() @Matches(/\S/) @MaxLength(100) name!: string;
  @IsString() @Matches(/\S/) @MaxLength(60) account!: string;
  @LogoImage(70_000) logo?: string | null;
}

export class CompanyDto {
  @IsString() @MaxLength(200) nameTh!: string;
  @IsString() @MaxLength(200) nameEn!: string;
  @ValidateIf(filled) @Matches(/^\d{13}$/, { message: "เลขประจำตัวผู้เสียภาษีต้องเป็นตัวเลข 13 หลัก" }) taxId!: string;
  @IsString() @MaxLength(100) branch!: string;
  @IsString() @MaxLength(500) address!: string;
  @IsString() @MaxLength(50) phone!: string;
  @ValidateIf(filled) @IsEmail({}, { message: "รูปแบบอีเมลไม่ถูกต้อง" }) @MaxLength(254) email!: string;
  @IsString() @MaxLength(200) website!: string;
  @LogoImage(500_000) logo?: string | null;
  @IsArray() @ArrayMaxSize(3) @ValidateNested({ each: true }) @Type(() => BankDto) banks!: BankDto[];
}

const range = { maxDecimalPlaces: 2 };
export class RentalRulesDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(31) @IsNumber(range, { each: true }) @Min(0.01, { each: true }) @Max(1000, { each: true }) dayRates!: number[];
  @IsNumber(range) @Min(0) @Max(1000) extraDayRate!: number;
  @IsInt() @Min(1) @Max(24) overtimeHours!: number;
}

const MAX_LOG_DAYS = 3650;

export class LogRetentionDto {
  /** null keeps everything; leaving the field out is an error, not "keep". */
  @ValidateIf((_, value) => value !== null)
  @IsInt({ message: "จำนวนวันต้องเป็นจำนวนเต็ม" })
  @Min(1, { message: "เก็บประวัติอย่างน้อย 1 วัน" })
  @Max(MAX_LOG_DAYS, { message: `เก็บประวัติได้ไม่เกิน ${MAX_LOG_DAYS} วัน` })
  days!: number | null;
}

export class ExpiredLogsQuery {
  @Type(() => Number)
  @IsInt({ message: "จำนวนวันต้องเป็นจำนวนเต็ม" })
  @Min(1)
  @Max(MAX_LOG_DAYS)
  days!: number;
}
