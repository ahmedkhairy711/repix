import { ApiProperty } from '@nestjs/swagger';
import { ChannelProviderKind } from '@repix/contracts';
import type { ConnectChannelInputDto } from '@repix/contracts';
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

const PROVIDERS = Object.values(ChannelProviderKind);

export class ConnectChannelDto implements ConnectChannelInputDto {
  @ApiProperty({ enum: PROVIDERS })
  @IsIn(PROVIDERS)
  provider!: ChannelProviderKind;

  @ApiProperty({
    description: 'WhatsApp Phone Number ID or Facebook Page ID',
    example: '100000000000001',
  })
  @IsString()
  @MinLength(2)
  @MaxLength(128)
  externalAccountId!: string;

  @ApiProperty({ example: 'Noor Clinic Messenger' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName!: string;

  @ApiProperty({
    description: 'Meta permanent System User or Page access token (encrypted at rest)',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(2048)
  accessToken!: string;
}
