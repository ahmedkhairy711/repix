import { IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateCopilotPortalSessionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  systemId!: string;
}
