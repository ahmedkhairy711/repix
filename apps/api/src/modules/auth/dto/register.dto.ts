import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { LanguageCode, RegisterInput } from '@repix/contracts';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CreateWorkspaceDto } from '../../tenants/dto/create-workspace.dto.js';

export class RegisterDto implements RegisterInput {
  @ApiProperty({ example: 'Ahmed Khairy', minLength: 2, maxLength: 120 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @ApiProperty({ example: 'ahmed@noorclinic.com', maxLength: 255 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(255)
  email!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({ enum: ['ar', 'en'], default: 'ar' })
  @IsOptional()
  @IsIn(['ar', 'en'])
  preferredLanguage?: LanguageCode;

  @ApiPropertyOptional({ type: () => CreateWorkspaceDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateWorkspaceDto)
  workspace?: CreateWorkspaceDto;
}
