import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { CreateWorkspaceInput, LanguageCode } from '@repix/contracts';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  registerDecorator,
} from 'class-validator';
import type { ValidationOptions } from 'class-validator';

const SUPPORTED_IANA_TIMEZONES = new Set<string>(['UTC', ...Intl.supportedValuesOf('timeZone')]);

export function IsIanaTimezone(validationOptions?: ValidationOptions) {
  return (object: object, propertyName: string): void => {
    registerDecorator({
      name: 'isIanaTimezone',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          return typeof value === 'string' && SUPPORTED_IANA_TIMEZONES.has(value);
        },
        defaultMessage(): string {
          return 'timezone must be a valid IANA timezone identifier (e.g. Africa/Cairo)';
        },
      },
    });
  };
}

export class CreateWorkspaceDto implements CreateWorkspaceInput {
  @ApiProperty({ example: 'Noor Clinic', minLength: 2, maxLength: 120 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ example: 'noor-clinic', maxLength: 63 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') {
      return value;
    }
    const trimmed = value.trim().toLowerCase();
    return trimmed.length > 0 ? trimmed : undefined;
  })
  @IsString()
  @MinLength(2)
  @MaxLength(63)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug must contain only lowercase letters, numbers, and single hyphens',
  })
  slug?: string;

  @ApiPropertyOptional({ enum: ['ar', 'en'], default: 'ar' })
  @IsOptional()
  @IsIn(['ar', 'en'])
  defaultLanguage?: LanguageCode;

  @ApiPropertyOptional({ example: 'Africa/Cairo', default: 'Africa/Cairo' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(64)
  @IsIanaTimezone()
  timezone?: string;
}
