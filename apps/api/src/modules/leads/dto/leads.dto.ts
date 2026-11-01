import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LEAD_INTEREST_MAX_LENGTH, LEAD_NOTE_MAX_LENGTH, LeadStatus } from '@repix/contracts';
import type { AddLeadNoteInput, CreateLeadInput, UpdateLeadInput } from '@repix/contracts';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

const STATUSES = Object.values(LeadStatus);

/** Trims text; blank becomes null so the field is cleared. */
function blankToNull({ value }: { value: unknown }): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export class ListLeadsQueryDto {
  @ApiPropertyOptional({ enum: STATUSES })
  @IsOptional()
  @IsIn(STATUSES)
  status?: LeadStatus;
}

export class CreateLeadDto implements CreateLeadInput {
  @ApiPropertyOptional({ maxLength: LEAD_INTEREST_MAX_LENGTH })
  @IsOptional()
  @Transform(blankToNull)
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(LEAD_INTEREST_MAX_LENGTH)
  interest?: string;
}

export class UpdateLeadDto implements UpdateLeadInput {
  @ApiPropertyOptional({ enum: STATUSES })
  @IsOptional()
  @IsIn(STATUSES)
  status?: LeadStatus;

  @ApiPropertyOptional({ maxLength: LEAD_INTEREST_MAX_LENGTH, nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(LEAD_INTEREST_MAX_LENGTH)
  interest?: string | null;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedVersion: number;
}

export class AddLeadNoteDto implements AddLeadNoteInput {
  @ApiProperty({ maxLength: LEAD_NOTE_MAX_LENGTH })
  @IsString()
  @MaxLength(LEAD_NOTE_MAX_LENGTH)
  @Matches(/\S/, { message: 'body must not be blank' })
  body: string;
}
