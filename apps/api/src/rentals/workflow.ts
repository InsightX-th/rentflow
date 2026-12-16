import {
  applyDecorators, ArgumentsHost, BadRequestException, Catch, ConflictException,
  ExceptionFilter, NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PROJECT_STAGES, type ProjectStatus } from "@rentflow/shared";
import { IsDefined, IsISO8601, IsObject, IsString, Matches, MaxLength, ValidateBy, ValidateIf, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import type { Response } from "express";

export const IfProvided = () => ValidateIf((_object, value: unknown) => value !== undefined);
export const Text = (max = 200) => applyDecorators(IsString(), Matches(/\S/), MaxLength(max));
export const DateInput = () => applyDecorators(IsISO8601({ strict: true, strictSeparator: true }),
  Matches(/^\d{4}-\d{2}-\d{2}(?:T.*(?:Z|[+-]\d\d:\d\d))?$/));
export const Money = (digits = 10) => {
  const format = new RegExp(`^\\d{1,${digits}}(?:\\.\\d{1,2})?$`);
  return ValidateBy({
    name: "money",
    validator: {
      validate: (value: unknown) =>
        (typeof value === "string" || typeof value === "number") && format.test(String(value)),
      defaultMessage: (args) => `${args?.property ?? "value"} must be a non-negative amount with up to two decimal places`,
    },
  });
};

export const jsonValue = (value: unknown): value is Prisma.InputJsonValue | null => {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(jsonValue);
  return typeof value === "object" &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) &&
    Object.values(value).every(jsonValue);
};

export const JsonInput = () => ValidateBy({
  name: "jsonInput",
  validator: { validate: jsonValue, defaultMessage: (args) => `${args?.property ?? "value"} must be JSON` },
});

export const prismaJson = (value: Prisma.InputJsonValue | null | undefined) => {
  return value === null ? Prisma.DbNull : value;
};

export const dates = (start: string | Date, end: string | Date) => {
  const startDate = new Date(start);
  const endDate = new Date(end);
  if (!(startDate < endDate)) throw new BadRequestException("endDate must be after startDate");
  return { startDate, endDate };
};

/** List filter: whole days in Thailand, both ends included. Undefined unless both are given. */
export const dayWindow = (from?: string, to?: string): { gte: Date; lte: Date } | undefined => {
  if (!from && !to) return undefined;
  const valid = (day: string | undefined): day is string =>
    typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day));
  if (!valid(from) || !valid(to) || from > to) throw new BadRequestException("ช่วงวันที่ไม่ถูกต้อง");
  return { gte: new Date(`${from}T00:00:00+07:00`), lte: new Date(`${to}T23:59:59.999+07:00`) };
};

/** Records whose period touches the window. */
export const overlapping = (window: { gte: Date; lte: Date } | undefined) =>
  window ? { startDate: { lte: window.lte }, endDate: { gte: window.gte } } : {};

export const required = <T>(value: T | undefined | null, field: string): T => {
  if (value === undefined || value === null) throw new BadRequestException(`${field} is required`);
  return value;
};

export const paging = (page = "1", pageSize = "20") => {
  const parsedPage = Number.parseInt(page, 10);
  const p = Number.isSafeInteger(parsedPage) ? Math.min(10_000_000, Math.max(1, parsedPage)) : 1;
  const ps = Math.min(100, Math.max(1, Number.parseInt(pageSize, 10) || 20));
  return { page: p, pageSize: ps, skip: (p - 1) * ps, take: ps };
};

// PostgreSQL holds this lock until commit, including across API processes.
export const lockRow = async (tx: Prisma.TransactionClient, table: "equipment" | "projects" | "invoices" | "quotations" | "contracts" | "users", id: string) => {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM ${Prisma.raw(table)} WHERE "id" = ${id} FOR UPDATE`;
  if (!rows.length) throw new NotFoundException("ไม่พบรายการนี้");
};

export const projectCustomer = async (tx: Prisma.TransactionClient, projectId: string | null | undefined, customerId: string) => {
  if (!projectId) return;
  await lockRow(tx, "projects", projectId);
  const project = await tx.project.findUniqueOrThrow({ where: { id: projectId } });
  if (project.customerId !== customerId) throw new BadRequestException("ลูกค้าต้องตรงกับโปรเจกต์");
};

/** Moves a project forward when the work itself shows it got there. Never moves it back, and leaves closed projects alone. */
export const advanceProject = async (
  tx: Prisma.TransactionClient, id: string | null | undefined, to: ProjectStatus, only?: readonly ProjectStatus[],
) => {
  if (!id) return;
  const stages: readonly string[] = PROJECT_STAGES;
  const earlier = only ?? PROJECT_STAGES.slice(0, stages.indexOf(to));
  await tx.project.updateMany({ where: { id, status: { in: [...earlier] } }, data: { status: to } });
};

/** "QT-2026-0007": one more than the highest number this year. */
export const nextNumber = (prefix: string, used: readonly { number: string }[]) => {
  const head = documentSeries(prefix);
  const highest = used.reduce((max, { number }) => {
    const tail = number.slice(head.length);
    return number.startsWith(head) && /^\d{1,9}$/.test(tail) ? Math.max(max, Number(tail)) : max;
  }, 0);
  return head + String(highest + 1).padStart(4, "0");
};
export const documentSeries = (prefix: string) => `${prefix}-${new Date().getFullYear()}-`;

@Catch(Prisma.PrismaClientKnownRequestError)
export class WorkflowErrors implements ExceptionFilter {
  catch(error: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const conflicts = ["P2002", "P2003", "P2014", "P2034"];
    if (error.code === "P2025") {
      response.status(404).json({ statusCode: 404, message: "ไม่พบรายการนี้" });
    } else if (conflicts.includes(error.code)) {
      response.status(409).json({ statusCode: 409, message: "ข้อมูลนี้มีอยู่แล้ว ถูกใช้งานอยู่ หรือมีคนแก้พร้อมกัน" });
    } else {
      response.status(500).json({ statusCode: 500, message: "ระบบขัดข้อง กรุณาลองใหม่" });
    }
  }
}

export const checkCapacity = (peak: number, capacity: number) => {
  if (peak > capacity) throw new ConflictException("อุปกรณ์ไม่พอในช่วงเวลานี้");
};

export const referenceId = (
  id: string | null | undefined, relation: ConnectDto | undefined, field: string,
) => {
  if (id !== undefined && relation !== undefined && id !== relation.connect.id) {
    throw new BadRequestException(`${field} and connect must match`);
  }
  return id === undefined ? relation?.connect.id : id;
};

class RecordIdDto {
  @Text() id: string;
}

export class ConnectDto {
  @IsDefined() @IsObject() @ValidateNested() @Type(() => RecordIdDto)
  connect: RecordIdDto;
}

export const Connect = () => applyDecorators(
  IfProvided(), IsObject(), ValidateNested(), Type(() => ConnectDto),
);
