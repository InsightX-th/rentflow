import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { PROJECT_STATUSES } from "@rentflow/shared";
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
  @IfProvided() @IsIn(PROJECT_STATUSES) status?: string;
  @IsOptional() @Money() budget?: string | number | null;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string | null;
}

export const milestoneKeys = ["prepareAt", "deliverAt", "setupAt", "startAt", "endAt", "teardownAt", "returnAt"] as const;

/** In working order. Steps that are not planned yet are null. */
export class MilestonesDto implements Partial<Record<(typeof milestoneKeys)[number], string | null>> {
  @IsOptional() @DateInput() prepareAt?: string | null;
  @IsOptional() @DateInput() deliverAt?: string | null;
  @IsOptional() @DateInput() setupAt?: string | null;
  @IsOptional() @DateInput() startAt?: string | null;
  @IsOptional() @DateInput() endAt?: string | null;
  @IsOptional() @DateInput() teardownAt?: string | null;
  @IsOptional() @DateInput() returnAt?: string | null;
}
