import {
  BadRequestException, Body, ConflictException, Controller, Get, NotFoundException,
  Param, Patch, Post, Req,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, Length, MaxLength } from "class-validator";
import { roles, type Role } from "../auth/permissions";
import { publicUser } from "../auth/auth.service";
import type { SessionRequest } from "../auth/session.guard";
import { PrismaService } from "../prisma/prisma.service";

const userFields = { ...publicUser, phone: true, isActive: true } satisfies Prisma.UserSelect;

class CreateUserDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @Length(1, 120)
  name!: string;

  @IsIn(roles)
  role!: Role;

  @IsString()
  @Length(12, 72)
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
}

class UpdateUserDto {
  @IsOptional()
  @IsString()
  @Length(1, 120)
  name?: string;

  @IsOptional()
  @IsIn(roles)
  role?: Role;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  @Length(12, 72)
  password?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
}

const hashPassword = (password: string) => {
  if (Buffer.byteLength(password, "utf8") > 72) throw new BadRequestException("รหัสผ่านยาวเกินกำหนด");
  return bcrypt.hash(password, 12);
};

@Controller("users")
export class UsersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  findAll() {
    return this.prisma.user.findMany({ select: userFields, orderBy: { name: "asc" } });
  }

  @Get(":id")
  async findOne(@Param("id") id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: userFields });
    if (!user) throw new NotFoundException("ไม่พบผู้ใช้");
    return user;
  }

  @Post()
  async create(@Body() dto: CreateUserDto, @Req() request: SessionRequest) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException("กรุณากรอกชื่อผู้ใช้");
    const passwordHash = await hashPassword(dto.password);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { email: dto.email.trim().toLowerCase(), name, role: dto.role, phone: dto.phone, passwordHash },
          select: userFields,
        });
        await tx.activityLog.create({
          data: { userId: request.user.id, action: "CREATE", entity: "USER", entityId: user.id },
        });
        return user;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("อีเมลนี้ถูกใช้งานแล้ว");
      }
      throw error;
    }
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() dto: UpdateUserDto, @Req() request: SessionRequest) {
    const { password, role, isActive, phone } = dto;
    const name = dto.name?.trim();
    if (name === "") throw new BadRequestException("กรุณากรอกชื่อผู้ใช้");
    if (id === request.user.id && (isActive === false || (role && role !== "OWNER"))) {
      throw new BadRequestException("บัญชีผู้ดูแลที่กำลังใช้งานต้องเปิดอยู่และมีสิทธิ์ผู้ดูแล");
    }
    const passwordHash = password ? await hashPassword(password) : undefined;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id },
          data: { name, role: role ?? undefined, isActive: isActive ?? undefined, phone, passwordHash },
          select: userFields,
        });
        if (passwordHash || isActive === false) await tx.session.deleteMany({ where: { userId: id } });
        await tx.activityLog.create({
          data: { userId: request.user.id, action: "UPDATE", entity: "USER", entityId: id },
        });
        return user;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        throw new NotFoundException("ไม่พบผู้ใช้");
      }
      throw error;
    }
  }
}
