import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BusinessCategory, BusinessFieldError } from '@repix/contracts';
import type {
  LanguageCode,
  UpdateBusinessProfileInput,
  UpdateWorkingHoursInput,
  WeeklyHours,
} from '@repix/contracts';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { IsIanaTimezone } from '../../tenants/dto/create-workspace.dto.js';
import { normalizePhoneNumber } from '../../../common/policies/phone-number.js';

interface TransformInput {
  value: unknown;
}

/** Trims text; blank optional values become null so a field can be cleared. */
function blankToNull({ value }: TransformInput): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Invalid numbers pass through unchanged so the E.164 check below rejects them. */
function toE164({ value }: TransformInput): unknown {
  const cleaned = blankToNull({ value });
  return typeof cleaned === 'string' ? (normalizePhoneNumber(cleaned) ?? cleaned) : cleaned;
}

function toLowerEmail({ value }: TransformInput): unknown {
  const cleaned = blankToNull({ value });
  return typeof cleaned === 'string' ? cleaned.toLowerCase() : cleaned;
}

const E164 = /^\+[1-9]\d{7,14}$/;

export class UpdateBusinessProfileDto implements UpdateBusinessProfileInput {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedVersion!: number;

  @ApiProperty({ minLength: 2, maxLength: 120 })
  @Transform(({ value }: TransformInput) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: BusinessFieldError.DisplayNameLength })
  @MinLength(2, { message: BusinessFieldError.DisplayNameLength })
  @MaxLength(120, { message: BusinessFieldError.DisplayNameLength })
  displayName!: string;

  @ApiProperty({ enum: Object.values(BusinessCategory) })
  @IsIn(Object.values(BusinessCategory), { message: BusinessFieldError.CategoryRequired })
  category!: BusinessCategory;

  @ApiPropertyOptional({ maxLength: 60, nullable: true })
  @Transform(blankToNull)
  @ValidateIf(
    (dto: UpdateBusinessProfileDto) =>
      dto.category === BusinessCategory.Other || typeof dto.categoryCustomLabel === 'string',
  )
  @IsString({ message: BusinessFieldError.CustomLabelRequired })
  @MaxLength(60, { message: BusinessFieldError.TextTooLong })
  categoryCustomLabel?: string | null;

  @ApiPropertyOptional({ maxLength: 500, nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString({ message: BusinessFieldError.TextTooLong })
  @MaxLength(500, { message: BusinessFieldError.TextTooLong })
  description?: string | null;

  @ApiProperty({ enum: ['ar', 'en'] })
  @IsIn(['ar', 'en'], { message: BusinessFieldError.InvalidLanguage })
  defaultLanguage!: LanguageCode;

  @ApiProperty({ example: 'Africa/Cairo' })
  @IsString({ message: BusinessFieldError.InvalidTimezone })
  @IsIanaTimezone({ message: BusinessFieldError.InvalidTimezone })
  timezone!: string;

  @ApiPropertyOptional({ example: '01012345678', nullable: true })
  @IsOptional()
  @Transform(toE164)
  @Matches(E164, { message: BusinessFieldError.InvalidPhone })
  publicPhone?: string | null;

  @ApiPropertyOptional({ example: '01012345678', nullable: true })
  @IsOptional()
  @Transform(toE164)
  @Matches(E164, { message: BusinessFieldError.InvalidPhone })
  publicWhatsapp?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(toLowerEmail)
  @MaxLength(255, { message: BusinessFieldError.InvalidEmail })
  @IsEmail({}, { message: BusinessFieldError.InvalidEmail })
  businessEmail?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @MaxLength(2048, { message: BusinessFieldError.InvalidWebsite })
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: BusinessFieldError.InvalidWebsite },
  )
  website?: string | null;

  @ApiPropertyOptional({ maxLength: 120, nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString({ message: BusinessFieldError.TextTooLong })
  @MaxLength(120, { message: BusinessFieldError.TextTooLong })
  governorateCity?: string | null;

  @ApiPropertyOptional({ maxLength: 250, nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString({ message: BusinessFieldError.TextTooLong })
  @MaxLength(250, { message: BusinessFieldError.TextTooLong })
  streetAddress?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @MaxLength(2048, { message: BusinessFieldError.InvalidMapLink })
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: BusinessFieldError.InvalidMapLink },
  )
  mapLink?: string | null;
}

export class UpdateWorkingHoursDto implements UpdateWorkingHoursInput {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedHoursVersion!: number;

  /** Structure is validated by the working hours policy, which reports per-day errors. */
  @ApiProperty({ type: 'object', additionalProperties: true })
  @IsObject({ message: BusinessFieldError.InvalidHours })
  hours!: WeeklyHours;
}
