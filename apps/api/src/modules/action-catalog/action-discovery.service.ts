import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ACTION_DEFINITION_LIMIT_PER_SYSTEM,
  ActionDiscoveryOperation,
  ActionDiscoverySource,
  AiFeatureSource,
  AuthErrorCode,
  type CommitDiscoveredActionsInput,
  type CommitDiscoveredActionsResultDto,
  type DiscoveredActionDraftDto,
  type EnrichDiscoveredActionsInput,
  type EnrichDiscoveredActionsResultDto,
  type EnrichedActionMetadataDto,
  type PreviewActionDiscoveryInput,
  type PreviewActionDiscoveryResultDto,
} from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { NodeEnv, type Env } from '../../config/env.validation.js';
import { AuditOutcome, type ActionDefinition } from '../../generated/prisma/client.js';
import { AiExecutionService } from '../ai/ai-execution.service.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import {
  toActionDefinitionDto,
  toNullableJsonInput,
  toPrismaJsonValue,
} from './action-definition-helpers.js';
import { classifyNoisyEndpoint } from './action-noise-filter.js';
import {
  isRecord,
  OpenApiImportError,
  toImportSlug,
  type ParsedOpenApiAction,
} from './api-spec-import.shared.js';
import { parseCurlCommandToAction } from './curl-importer.js';
import { isHarDocument, parseHarContentToActions } from './har-importer.js';
import { parseOpenApiSpecToActions } from './openapi-importer.js';
import { isPostmanCollection } from './postman-importer.js';
import { fetchSwaggerSpecFromUrl } from './swagger-url-fetcher.js';

function detectSpecFormat(raw: string): 'openapi' | 'postman' | 'har' {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (isRecord(parsed)) {
        if (isHarDocument(parsed)) {
          return 'har';
        }
        if (isPostmanCollection(parsed)) {
          return 'postman';
        }
      }
    } catch {
      return 'openapi';
    }
  }
  return 'openapi';
}

function extractJsonArrayFromAiText(raw: string): unknown[] {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end <= start) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(cleaned.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

@Injectable()
export class ActionDiscoveryService {
  private readonly logger = new Logger(ActionDiscoveryService.name);
  private readonly isProduction: boolean;
  private readonly allowLocalDevEgress: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<Env, true>,
    private readonly auditService: AuditService,
    private readonly aiExecutionService: AiExecutionService,
  ) {
    this.isProduction = this.configService.get('NODE_ENV', { infer: true }) === NodeEnv.Production;
    this.allowLocalDevEgress = this.configService.get('ALLOW_LOCAL_DEV_EGRESS', { infer: true });
  }

  private async ensureSystemOwned(tenantId: string, systemId: string): Promise<void> {
    const found = await this.prisma.externalSystem.findFirst({
      where: { id: systemId, tenantId },
      select: { id: true },
    });
    if (!found) {
      throw new NotFoundException({
        code: AuthErrorCode.ExternalSystemNotFound,
        message: 'External system not found',
      });
    }
  }

  async preview(
    tenantId: string,
    systemId: string,
    input: PreviewActionDiscoveryInput,
  ): Promise<PreviewActionDiscoveryResultDto> {
    await this.ensureSystemOwned(tenantId, systemId);

    let parsedActions: ParsedOpenApiAction[] = [];
    let detectedFormat: PreviewActionDiscoveryResultDto['detectedFormat'] = 'openapi';
    let resolvedSpecUrl: string | null = null;
    let sanitizedHeadersCount = 0;

    try {
      switch (input.source) {
        case ActionDiscoverySource.Curl: {
          const res = parseCurlCommandToAction(input.content ?? '');
          parsedActions = [res.action];
          detectedFormat = 'curl';
          sanitizedHeadersCount = res.sanitizedHeadersCount;
          break;
        }
        case ActionDiscoverySource.Har: {
          const res = parseHarContentToActions(input.content ?? '');
          parsedActions = res.actions;
          detectedFormat = 'har';
          sanitizedHeadersCount = res.sanitizedHeadersCount;
          break;
        }
        case ActionDiscoverySource.SpecText: {
          const content = input.content ?? '';
          const format = detectSpecFormat(content);
          detectedFormat = format;
          if (format === 'har') {
            const res = parseHarContentToActions(content);
            parsedActions = res.actions;
            sanitizedHeadersCount = res.sanitizedHeadersCount;
          } else {
            parsedActions = parseOpenApiSpecToActions(content);
          }
          break;
        }
        case ActionDiscoverySource.SwaggerUrl: {
          if (!input.specUrl || input.specUrl.trim().length === 0) {
            throw new OpenApiImportError('Provide a Swagger/OpenAPI URL to fetch');
          }
          const fetched = await fetchSwaggerSpecFromUrl({
            specUrl: input.specUrl,
            authHeader: input.authHeader,
            isProduction: this.isProduction,
            allowLocalDevEgress: this.allowLocalDevEgress,
          });
          resolvedSpecUrl = fetched.resolvedSpecUrl;
          detectedFormat = detectSpecFormat(fetched.specContent);
          parsedActions = parseOpenApiSpecToActions(fetched.specContent);
          break;
        }
        default: {
          const exhaustive: never = input.source;
          throw new OpenApiImportError(`Unsupported discovery source: ${String(exhaustive)}`);
        }
      }
    } catch (error: unknown) {
      throw new BadRequestException({
        code: AuthErrorCode.OpenApiImportInvalid,
        message:
          error instanceof OpenApiImportError ? error.message : 'Invalid API discovery input',
      });
    }

    const existing = await this.prisma.actionDefinition.findMany({
      where: { tenantId, systemId },
      select: { slug: true },
    });
    const existingSlugs = new Set(existing.map((row) => row.slug));

    let noisyCount = 0;
    const drafts: DiscoveredActionDraftDto[] = parsedActions.map((action) => {
      const noise = classifyNoisyEndpoint(action.httpMethod, action.pathTemplate);
      if (noise.isNoisy) {
        noisyCount += 1;
      }
      return {
        slug: action.slug,
        displayNameAr: action.displayNameAr,
        displayNameEn: action.displayNameEn,
        description: action.description,
        httpMethod: action.httpMethod,
        pathTemplate: action.pathTemplate,
        inputSchemaJson: action.inputSchemaJson,
        requestMappingJson: action.requestMappingJson,
        riskTier: action.riskTier,
        operation: existingSlugs.has(action.slug)
          ? ActionDiscoveryOperation.Update
          : ActionDiscoveryOperation.New,
        isNoisy: noise.isNoisy,
        noiseReason: noise.noiseReason,
        sanitizedHeadersCount:
          input.source === ActionDiscoverySource.Curl ? sanitizedHeadersCount : 0,
      };
    });

    return {
      detectedFormat,
      resolvedSpecUrl,
      totalParsed: drafts.length,
      noisyCount,
      sanitizedHeadersCount,
      drafts,
    };
  }

  async enrichDrafts(
    tenantId: string,
    systemId: string,
    actorUserId: string,
    input: EnrichDiscoveredActionsInput,
    requestId?: string | null,
  ): Promise<EnrichDiscoveredActionsResultDto> {
    await this.ensureSystemOwned(tenantId, systemId);
    const batch = input.actions.slice(0, 25);

    const compactPromptItems = batch.map((item) => ({
      slug: item.slug,
      method: item.httpMethod,
      path: item.pathTemplate,
      params: isRecord(item.inputSchemaJson.properties)
        ? Object.keys(item.inputSchemaJson.properties)
        : [],
      hint: item.description.slice(0, 140),
    }));

    const aiResponse = await this.aiExecutionService.generate({
      tenantId,
      actorUserId,
      ...(requestId ? { requestId } : {}),
      featureSource: AiFeatureSource.Copilot,
      temperature: 0.1,
      maxOutputTokens: 1600,
      messages: [
        {
          role: 'system',
          content:
            'You are a B2B CRM API naming assistant. Given REST endpoints, return ONLY a valid JSON array (no prose) where each element has exact keys: "slug", "displayNameAr" (concise clear Arabic business label, 2-6 words), "displayNameEn" (concise English label, 2-6 words), and "description" (1 clear sentence describing when an AI assistant should call this tool, mentioning key parameters).',
        },
        {
          role: 'user',
          content: JSON.stringify(compactPromptItems),
        },
      ],
    });

    const parsedArray = extractJsonArrayFromAiText(aiResponse.text);
    const bySlug = new Map<string, EnrichedActionMetadataDto>();
    for (const rawItem of parsedArray) {
      if (!isRecord(rawItem)) {
        continue;
      }
      const slug = typeof rawItem.slug === 'string' ? rawItem.slug.trim() : '';
      const displayNameAr =
        typeof rawItem.displayNameAr === 'string' ? rawItem.displayNameAr.trim() : '';
      const displayNameEn =
        typeof rawItem.displayNameEn === 'string' ? rawItem.displayNameEn.trim() : '';
      const description = typeof rawItem.description === 'string' ? rawItem.description.trim() : '';
      if (slug && displayNameAr && displayNameEn && description) {
        bySlug.set(slug, {
          slug,
          displayNameAr: displayNameAr.slice(0, 120),
          displayNameEn: displayNameEn.slice(0, 120),
          description: description.slice(0, 1000),
        });
      }
    }

    const items = [...bySlug.values()];
    if (items.length === 0) {
      this.logger.warn({ tenantId, systemId }, 'AI action enrichment returned no parseable items');
    }

    return {
      enrichedCount: items.length,
      items,
    };
  }

  /**
   * Commits selected discovered actions with Safe Merge semantics:
   * - New slugs are created disabled (`isEnabled: false`).
   * - Existing slugs update ONLY `httpMethod`, `pathTemplate`, `inputSchemaJson`, and `requestMappingJson`,
   *   strictly preserving custom Arabic/English labels, `outputAllowlist`, policies, roles, and `isEnabled`.
   */
  async commit(
    tenantId: string,
    systemId: string,
    actorUserId: string,
    input: CommitDiscoveredActionsInput,
    requestId?: string | null,
  ): Promise<CommitDiscoveredActionsResultDto> {
    await this.ensureSystemOwned(tenantId, systemId);

    const dedupedBySlug = new Map<string, CommitDiscoveredActionsInput['actions'][number]>();
    for (const item of input.actions) {
      const slug = toImportSlug(item.slug);
      if (!dedupedBySlug.has(slug)) {
        dedupedBySlug.set(slug, { ...item, slug });
      }
    }
    const normalizedItems = [...dedupedBySlug.values()];

    return this.prisma.$transaction(async (tx) => {
      const existingRows = await tx.actionDefinition.findMany({
        where: { tenantId, systemId },
      });
      const existingBySlug = new Map(existingRows.map((row) => [row.slug, row]));

      const newItems = normalizedItems.filter((item) => !existingBySlug.has(item.slug));
      if (existingRows.length + newItems.length > ACTION_DEFINITION_LIMIT_PER_SYSTEM) {
        throw new ConflictException({
          code: AuthErrorCode.ActionDefinitionLimitReached,
          message: `Importing ${String(newItems.length)} new actions would exceed the ${String(ACTION_DEFINITION_LIMIT_PER_SYSTEM)} action limit`,
        });
      }

      const persisted: ActionDefinition[] = [];
      let createdCount = 0;
      let updatedCount = 0;

      for (const item of normalizedItems) {
        const existing = existingBySlug.get(item.slug);
        if (existing) {
          // Safe Merge: refresh route & input schema only; preserve custom labels, allowlist, policies, & enabled flag
          // oxlint-disable-next-line eslint/no-await-in-loop
          const updated = await tx.actionDefinition.update({
            where: { id: existing.id, version: existing.version },
            data: {
              httpMethod: item.httpMethod,
              pathTemplate: item.pathTemplate.trim(),
              inputSchemaJson: toPrismaJsonValue(item.inputSchemaJson),
              requestMappingJson: toNullableJsonInput(item.requestMappingJson),
              version: { increment: 1 },
              updatedByUserId: actorUserId,
            },
          });
          persisted.push(updated);
          updatedCount += 1;
        } else {
          // oxlint-disable-next-line eslint/no-await-in-loop
          const created = await tx.actionDefinition.create({
            data: {
              tenantId,
              systemId,
              slug: item.slug,
              displayNameAr: item.displayNameAr.trim().slice(0, 120),
              displayNameEn: item.displayNameEn.trim().slice(0, 120),
              description: item.description.trim().slice(0, 1000),
              httpMethod: item.httpMethod,
              pathTemplate: item.pathTemplate.trim(),
              inputSchemaJson: toPrismaJsonValue(item.inputSchemaJson),
              requestMappingJson: toNullableJsonInput(item.requestMappingJson),
              outputAllowlist: [],
              riskTier: item.riskTier,
              requiredRoles: [],
              requiredPermissions: [],
              isEnabled: false,
              updatedByUserId: actorUserId,
            },
          });
          persisted.push(created);
          createdCount += 1;
        }
      }

      await this.auditService.record(
        {
          action: AuditAction.ActionDefinitionOpenApiImported,
          outcome: AuditOutcome.success,
          tenantId,
          actorUserId,
          targetType: 'external_system',
          targetId: systemId,
          requestId,
          metadata: { createdCount, updatedCount, mode: 'smart_discovery' },
        },
        tx,
      );

      return {
        createdCount,
        updatedCount,
        actions: persisted.map((row) => toActionDefinitionDto(row)),
      };
    });
  }
}
