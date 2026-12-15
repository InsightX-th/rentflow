import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { Connect, ConnectDto, DateInput, IfProvided, Money, Text } from "../rentals/workflow";

export class ProjectDto {
  @IfProvided() @Text() code?: string;
  @IfProvided() @Text() name?: string;
  @IfProvided() @Text() customerId?: string;
  @IsOptional() @Text() managerId?: string | null;
  @Connect() customer?: ConnectDto;
  @Connect() manager?: ConnectDto;
  @IsOptional() @IsString() @MaxLength(200) venue?: string | null;
  @IsOptional() @IsString() @MaxLength(200) province?: string | null;
  @DateInput() @IfProvided() startDate?: string;
  @DateInput() @IfProvided() endDate?: string;
  @IfProvided() @IsIn(["DRAFT", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]) status?: string;
  @IsOptional() @Money() budget?: string | number | null;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string | null;
}
