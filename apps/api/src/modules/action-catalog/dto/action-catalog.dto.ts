import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ActionHttpMethod,
  ActionRiskTier,
  ExecutionMode,
  ExternalSystemEnvironment,
  ExternalSystemStatus,
  type LookupBindingDto,
  type RequestFieldMappingDto,
  type ServerBoundParamDto,
} from '@repix/contracts';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateExternalSystemDto {
  @ApiProperty({ example: 'Acme Laravel CRM (Staging)' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ enum: Object.values(ExternalSystemEnvironment) })
  @IsEnum(ExternalSystemEnvironment)
  environment!: ExternalSystemEnvironment;

  @ApiProperty({ enum: Object.values(ExecutionMode) })
  @IsEnum(ExecutionMode)
  executionMode!: ExecutionMode;

  @ApiProperty({ example: 'https://staging-crm.acme.com' })
  @IsString()
  @MinLength(8)
  @MaxLength(2048)
  baseUrl!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedDomains?: string[];

  @ApiPropertyOptional({ example: '/api/me' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  identityEndpoint?: string | null;

  @ApiPropertyOptional({ example: '/api/repix/ping' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  handshakeEndpoint?: string | null;
}

export class UpdateExternalSystemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ enum: Object.values(ExecutionMode) })
  @IsOptional()
  @IsEnum(ExecutionMode)
  executionMode?: ExecutionMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(2048)
  baseUrl?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedDomains?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  identityEndpoint?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  handshakeEndpoint?: string | null;

  @ApiPropertyOptional({ enum: Object.values(ExternalSystemStatus) })
  @IsOptional()
  @IsEnum(ExternalSystemStatus)
  status?: ExternalSystemStatus;

  @ApiProperty()
  @IsInt()
  @Min(1)
  expectedVersion!: number;
}

export class RotateExternalSystemSecretsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  rotateServiceApiKey?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  rotateJwtSigningSecret?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  rotateSigningSecret?: boolean;

  @ApiProperty()
  @IsInt()
  @Min(1)
  expectedVersion!: number;
}

export class CreateActionDefinitionDto {
  @ApiProperty({ example: 'create_quote' })
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9_-]{1,79}$/)
  slug!: string;

  @ApiProperty({ example: 'إنشاء عرض سعر' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayNameAr!: string;

  @ApiProperty({ example: 'Create sales quote' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayNameEn!: string;

  @ApiProperty({ example: 'Creates a quote for a customer on a product.' })
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  description!: string;

  @ApiProperty({ enum: Object.values(ActionHttpMethod) })
  @IsEnum(ActionHttpMethod)
  httpMethod!: ActionHttpMethod;

  @ApiProperty({ example: '/api/repix/quotes' })
  @IsString()
  @MinLength(1)
  @MaxLength(512)
  pathTemplate!: string;

  @ApiProperty({ type: Object })
  @IsObject()
  inputSchemaJson!: Record<string, unknown>;

  @ApiPropertyOptional({ type: Array })
  @IsOptional()
  @IsArray()
  requestMappingJson?: RequestFieldMappingDto[] | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  responseRootPath?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  errorMessagePath?: string | null;

  @ApiPropertyOptional({ type: Array })
  @IsOptional()
  @IsArray()
  serverBoundParamsJson?: ServerBoundParamDto[] | null;

  @ApiPropertyOptional({ type: Array })
  @IsOptional()
  @IsArray()
  lookupBindingsJson?: LookupBindingDto[] | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  outputAllowlist?: string[];

  @ApiPropertyOptional({ enum: Object.values(ActionRiskTier) })
  @IsOptional()
  @IsEnum(ActionRiskTier)
  riskTier?: ActionRiskTier;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredRoles?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredPermissions?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;
}

export class UpdateActionDefinitionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayNameAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayNameEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ enum: Object.values(ActionHttpMethod) })
  @IsOptional()
  @IsEnum(ActionHttpMethod)
  httpMethod?: ActionHttpMethod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(512)
  pathTemplate?: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  inputSchemaJson?: Record<string, unknown>;

  @ApiPropertyOptional({ type: Array })
  @IsOptional()
  @IsArray()
  requestMappingJson?: RequestFieldMappingDto[] | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  responseRootPath?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  errorMessagePath?: string | null;

  @ApiPropertyOptional({ type: Array })
  @IsOptional()
  @IsArray()
  serverBoundParamsJson?: ServerBoundParamDto[] | null;

  @ApiPropertyOptional({ type: Array })
  @IsOptional()
  @IsArray()
  lookupBindingsJson?: LookupBindingDto[] | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  outputAllowlist?: string[];

  @ApiPropertyOptional({ enum: Object.values(ActionRiskTier) })
  @IsOptional()
  @IsEnum(ActionRiskTier)
  riskTier?: ActionRiskTier;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredRoles?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredPermissions?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @ApiProperty()
  @IsInt()
  @Min(1)
  expectedVersion!: number;
}

export class ImportOpenApiDto {
  @ApiProperty({
    description: 'Raw OpenAPI 3.0/3.1 JSON/YAML or Postman Collection v2.x JSON text',
  })
  @IsString()
  @MinLength(10)
  specContent!: string;
}

export class BulkToggleActionsDto {
  @ApiProperty()
  @IsBoolean()
  isEnabled!: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  actionIds?: string[];

  @ApiPropertyOptional({ enum: Object.values(ActionRiskTier) })
  @IsOptional()
  @IsEnum(ActionRiskTier)
  tierFilter?: ActionRiskTier;
}

export class DryRunActionDto {
  @ApiProperty({ type: Object })
  @IsObject()
  sampleParams!: Record<string, unknown>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  actorRoles?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  actorPermissions?: string[];

  @ApiPropertyOptional({
    description: 'Optional sample JSON response to preview allowlist redaction',
  })
  @IsOptional()
  sampleResponse?: unknown;
}
