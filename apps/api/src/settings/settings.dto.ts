import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, ValidateIf, ValidateNested } from "class-validator";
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

export class BankDto {
  @IsString() @Matches(/\S/) @MaxLength(100) name!: string;
  @IsString() @Matches(/\S/) @MaxLength(60) account!: string;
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
  // The PDF template writes this value into an <img src>, so only raster data URIs are accepted.
  @IsOptional() @MaxLength(500_000, { message: "โลโก้ใหญ่เกินไป" })
  @Matches(/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/, { message: "โลโก้ต้องเป็นไฟล์ PNG หรือ JPEG" })
  logo?: string | null;
  @IsArray() @ArrayMaxSize(3) @ValidateNested({ each: true }) @Type(() => BankDto) banks!: BankDto[];
}
