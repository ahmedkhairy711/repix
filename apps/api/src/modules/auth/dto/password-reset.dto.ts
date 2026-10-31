import { ApiProperty } from '@nestjs/swagger';
import type { ForgotPasswordInput, ResetPasswordInput } from '@repix/contracts';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class ForgotPasswordDto implements ForgotPasswordInput {
  @ApiProperty({ example: 'ahmed@noorclinic.com', maxLength: 255 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(255)
  email!: string;
}

export class ResetPasswordDto implements ResetPasswordInput {
  @ApiProperty({ description: 'Opaque single-use reset token from recovery link' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  token!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword!: string;
}
