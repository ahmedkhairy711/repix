import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ActionDiscoverySource,
  ActionHttpMethod,
  ActionRiskTier,
  OPENAPI_MAX_BYTES,
  type RequestFieldMappingDto,
} from '@repix/contracts';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class PreviewActionDiscoveryDto {
  @ApiProperty({ enum: Object.values(ActionDiscoverySource) })
  @IsEnum(ActionDiscoverySource)
  source!: ActionDiscoverySource;

  @ApiPropertyOptional({ description: 'Raw cURL command, OpenAPI/Postman text, or HAR JSON.' })
  @IsOptional()
  @IsString()
  @MaxLength(OPENAPI_MAX_BYTES)
  content?: string;

  @ApiPropertyOptional({ example: 'https://api.mycrm.com/openapi.json' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  specUrl?: string;

  @ApiPropertyOptional({
    description: 'Optional ephemeral Authorization header for protected Swagger URLs.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  authHeader?: string;
}

export class EnrichDiscoveredActionItemDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  slug!: string;

  @ApiProperty({ enum: Object.values(ActionHttpMethod) })
  @IsEnum(ActionHttpMethod)
  httpMethod!: ActionHttpMethod;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(512)
  pathTemplate!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(1000)
  description!: string;

  @ApiProperty({ type: Object })
  @IsObject()
  inputSchemaJson!: Record<string, unknown>;
}

export class EnrichDiscoveredActionsDto {
  @ApiProperty({ type: [EnrichDiscoveredActionItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(25)
  @ValidateNested({ each: true })
  @Type(() => EnrichDiscoveredActionItemDto)
  actions!: EnrichDiscoveredActionItemDto[];
}

export class CommitDiscoveredActionItemDto {
  @ApiProperty()
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9_-]{1,79}$/)
  slug!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  displayNameAr!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  displayNameEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  description!: string;

  @ApiProperty({ enum: Object.values(ActionHttpMethod) })
  @IsEnum(ActionHttpMethod)
  httpMethod!: ActionHttpMethod;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(512)
  pathTemplate!: string;

  @ApiProperty({ type: Object })
  @IsObject()
  inputSchemaJson!: Record<string, unknown>;

  @ApiProperty({ type: Array })
  @IsArray()
  requestMappingJson!: RequestFieldMappingDto[];

  @ApiProperty({ enum: Object.values(ActionRiskTier) })
  @IsEnum(ActionRiskTier)
  riskTier!: ActionRiskTier;
}

export class CommitDiscoveredActionsDto {
  @ApiProperty({ type: [CommitDiscoveredActionItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CommitDiscoveredActionItemDto)
  actions!: CommitDiscoveredActionItemDto[];
}
