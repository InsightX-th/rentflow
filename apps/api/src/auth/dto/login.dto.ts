import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class LoginDto {
  @IsEmail({}, { message: "อีเมลไม่ถูกต้อง" })
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(4, { message: "รหัสผ่านต้องอย่างน้อย 4 ตัวอักษร" })
  @MaxLength(72)
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  turnstileToken?: string;
}
