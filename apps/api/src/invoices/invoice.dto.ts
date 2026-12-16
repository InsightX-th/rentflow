import { Prisma } from "@prisma/client";
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";
import { Connect, ConnectDto, DateInput, IfProvided, JsonInput, Money, Text } from "../rentals/workflow";

export class InvoiceDto {
  @IfProvided() @Text() number?: string;
  @IsOptional() @Text() projectId?: string | null;
  @IfProvided() @Text() customerId?: string;
  @Connect() project?: ConnectDto;
  @Connect() customer?: ConnectDto;
  @IfProvided() @IsIn(["DRAFT", "SENT", "OVERDUE", "CANCELLED"]) status?: string;
  @IfProvided() @DateInput() issueDate?: string;
  @IfProvided() @DateInput() dueDate?: string;
  @IfProvided() @Money() subtotal?: string | number;
  @IfProvided() @Money(8) vat?: string | number;
  @IfProvided() @Money() total?: string | number;
  @IfProvided() @JsonInput() items?: Prisma.InputJsonValue | null;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string | null;
}

export class PaymentDto {
  @IfProvided() @IsUUID("4") requestId?: string;
  @Money() amount: string | number;
  @IfProvided() @IsIn(["TRANSFER", "CASH", "CARD", "QR"]) method?: string;
  @IsOptional() @Text() reference?: string | null;
  @IfProvided() @DateInput() paidAt?: string;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string | null;
}
