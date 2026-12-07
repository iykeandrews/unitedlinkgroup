import { Type } from "class-transformer";
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { historyCategories, disciplinaryTypes } from "./history.constants";
export { historyCategories, disciplinaryTypes } from "./history.constants";
export class HistoryWriteDto {
  @IsUUID() employeeId!: string;
  @IsDateString() occurredAt!: string;
  @IsIn(historyCategories.filter((category) => category !== "CALL_OUT")) category!: string;
  @IsString() @MinLength(3) @MaxLength(200) title!: string;
  @IsString() @MinLength(5) @MaxLength(15000) description!: string;
  @IsString() @MaxLength(15000) managementAction!: string;
  @IsString() @MaxLength(15000) employeeResponse!: string;
  @IsOptional() @IsIn(disciplinaryTypes) actionType?: string;
  @IsIn(["PENDING", "RESOLVED", "CLOSED"]) status!: string;
  @IsBoolean() sharedWithEmployee!: boolean;
  @IsOptional()
  @IsIn([
    "QUERY",
    "CALL_OUT",
    "ATTENDANCE",
    "SHIFT",
    "ASSESSMENT",
    "INCIDENT",
    "COMPLAINT",
    "EMPLOYMENT",
  ])
  sourceType?: string;
  @IsOptional() @IsUUID() sourceId?: string;
  @IsOptional() @IsInt() @Min(0) @Max(2147483647) version?: number;
  @IsOptional() @IsString() @MinLength(5) @MaxLength(1000) reason?: string;
}
export class HistoryFilterDto {
  @IsOptional() @IsUUID() employeeId?: string;
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsIn(historyCategories) category?: string;
  @IsOptional() @IsIn(disciplinaryTypes) actionType?: string;
  @IsOptional() @IsIn(["PENDING", "RESOLVED", "CLOSED"]) status?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsIn(["true", "false"]) register?: string;
  @IsOptional() @IsIn(["true", "false"]) archived?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page?: number;
}
export class HistoryArchiveDto {
  @IsInt() @Min(0) @Max(2147483647) version!: number;
  @IsString() @MinLength(5) @MaxLength(1000) reason!: string;
}
export class HistoryReadDto {
  @IsInt() @Min(0) @Max(2147483647) version!: number;
}
