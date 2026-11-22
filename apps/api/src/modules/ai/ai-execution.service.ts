import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AiConnectionTestResultDto,
  AiFeatureSource,
  AiUsageOutcome,
  TestAiConnectionInput,
} from '@repix/contracts';
import type { Env } from '../../config/env.validation.js';
import { AuditOutcome } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { AiConfigService } from './ai-config.service.js';
import { normalizeAiError } from './ai-error-normalizer.js';
import { AI_PROVIDER_FACTORY } from './ai-provider.port.js';
import type {
  AiExecutionError,
  AiGenerateRequest,
  AiGenerateResult,
  AiProviderFactoryPort,
  AiStreamEvent,
} from './ai-provider.port.js';
import { AiUsageService } from './ai-usage.service.js';

@Injectable()
export class AiExecutionService {
  private readonly logger = new Logger(AiExecutionService.name);
  private readonly timeoutMs: number;

  constructor(
    @Inject(AI_PROVIDER_FACTORY)
    private readonly providerFactory: AiProviderFactoryPort,
    private readonly aiConfigService: AiConfigService,
    private readonly aiUsageService: AiUsageService,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService<Env, true>,
  ) {
    this.timeoutMs = this.configService.get('AI_REQUEST_TIMEOUT_MS', { infer: true });
  }

  async generate(request: AiGenerateRequest): Promise<AiGenerateResult> {
    const startedAt = Date.now();
    const creds = await this.aiConfigService.resolveCredentialsForExecution(request.tenantId);

    try {
      await this.aiUsageService.assertWithinMonthlyQuota(request.tenantId, creds.monthlyTokenLimit);
    } catch (err: unknown) {
      const normalized = normalizeAiError(err);
      await this.aiUsageService.recordEvent({
        tenantId: request.tenantId,
        featureSource: request.featureSource,
        mode: creds.mode,
        provider: creds.provider,
        model: creds.model,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        latencyMs: Date.now() - startedAt,
        outcome: normalized.outcome,
        errorCode: normalized.errorCode,
        actorUserId: request.actorUserId ?? null,
        requestId: request.requestId ?? null,
      });
      throw normalized;
    }

    const adapter = this.providerFactory.create(creds.provider, creds.apiKey, creds.baseUrl);
    try {
      const raw = await adapter.generate({
        model: creds.model,
        messages: request.messages,
        ...(request.tools ? { tools: request.tools } : {}),
        ...(request.maxOutputTokens !== undefined
          ? { maxOutputTokens: request.maxOutputTokens }
          : {}),
        ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
        timeoutMs: this.timeoutMs,
      });

      const latencyMs = Date.now() - startedAt;
      const estimatedCostMicroUsd = await this.aiUsageService.recordEvent({
        tenantId: request.tenantId,
        featureSource: request.featureSource,
        mode: creds.mode,
        provider: creds.provider,
        model: creds.model,
        promptTokens: raw.promptTokens,
        completionTokens: raw.completionTokens,
        totalTokens: raw.totalTokens,
        latencyMs,
        outcome: AiUsageOutcome.Success,
        actorUserId: request.actorUserId ?? null,
        requestId: request.requestId ?? null,
      });

      return {
        text: raw.text,
        toolCalls: raw.toolCalls,
        finishReason: raw.finishReason,
        usage: {
          promptTokens: raw.promptTokens,
          completionTokens: raw.completionTokens,
          totalTokens: raw.totalTokens,
          estimatedCostMicroUsd,
        },
        provider: creds.provider,
        model: creds.model,
        mode: creds.mode,
        latencyMs,
      };
    } catch (err: unknown) {
      const normalized = normalizeAiError(err);
      const latencyMs = Date.now() - startedAt;
      await this.aiUsageService.recordEvent({
        tenantId: request.tenantId,
        featureSource: request.featureSource,
        mode: creds.mode,
        provider: creds.provider,
        model: creds.model,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        latencyMs,
        outcome: normalized.outcome,
        errorCode: normalized.errorCode,
        actorUserId: request.actorUserId ?? null,
        requestId: request.requestId ?? null,
      });
      this.logger.warn(
        {
          tenantId: request.tenantId,
          provider: creds.provider,
          model: creds.model,
          outcome: normalized.outcome,
          errorCode: normalized.errorCode,
          latencyMs,
        },
        'AI generate execution failed',
      );
      throw normalized;
    }
  }

  async *stream(request: AiGenerateRequest): AsyncIterable<AiStreamEvent> {
    const startedAt = Date.now();
    const creds = await this.aiConfigService.resolveCredentialsForExecution(request.tenantId);

    try {
      await this.aiUsageService.assertWithinMonthlyQuota(request.tenantId, creds.monthlyTokenLimit);
    } catch (err: unknown) {
      const normalized = normalizeAiError(err);
      await this.aiUsageService.recordEvent({
        tenantId: request.tenantId,
        featureSource: request.featureSource,
        mode: creds.mode,
        provider: creds.provider,
        model: creds.model,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        latencyMs: Date.now() - startedAt,
        outcome: normalized.outcome,
        errorCode: normalized.errorCode,
        actorUserId: request.actorUserId ?? null,
        requestId: request.requestId ?? null,
      });
      throw normalized;
    }

    const adapter = this.providerFactory.create(creds.provider, creds.apiKey, creds.baseUrl);
    try {
      for await (const chunk of adapter.stream({
        model: creds.model,
        messages: request.messages,
        ...(request.tools ? { tools: request.tools } : {}),
        ...(request.maxOutputTokens !== undefined
          ? { maxOutputTokens: request.maxOutputTokens }
          : {}),
        ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
        timeoutMs: this.timeoutMs,
      })) {
        if (chunk.type === 'text_delta') {
          yield chunk;
        } else if (chunk.type === 'tool_call') {
          yield chunk;
        } else {
          const latencyMs = Date.now() - startedAt;
          const estimatedCostMicroUsd = await this.aiUsageService.recordEvent({
            tenantId: request.tenantId,
            featureSource: request.featureSource,
            mode: creds.mode,
            provider: creds.provider,
            model: creds.model,
            promptTokens: chunk.result.promptTokens,
            completionTokens: chunk.result.completionTokens,
            totalTokens: chunk.result.totalTokens,
            latencyMs,
            outcome: AiUsageOutcome.Success,
            actorUserId: request.actorUserId ?? null,
            requestId: request.requestId ?? null,
          });
          yield {
            type: 'completed',
            result: {
              text: chunk.result.text,
              toolCalls: chunk.result.toolCalls,
              finishReason: chunk.result.finishReason,
              usage: {
                promptTokens: chunk.result.promptTokens,
                completionTokens: chunk.result.completionTokens,
                totalTokens: chunk.result.totalTokens,
                estimatedCostMicroUsd,
              },
              provider: creds.provider,
              model: creds.model,
              mode: creds.mode,
              latencyMs,
            },
          };
        }
      }
    } catch (err: unknown) {
      const normalized = normalizeAiError(err);
      const latencyMs = Date.now() - startedAt;
      await this.aiUsageService.recordEvent({
        tenantId: request.tenantId,
        featureSource: request.featureSource,
        mode: creds.mode,
        provider: creds.provider,
        model: creds.model,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        latencyMs,
        outcome: normalized.outcome,
        errorCode: normalized.errorCode,
        actorUserId: request.actorUserId ?? null,
        requestId: request.requestId ?? null,
      });
      throw normalized;
    }
  }

  async testConnection(
    tenantId: string,
    actorUserId: string,
    input: TestAiConnectionInput,
    requestId?: string | null,
  ): Promise<AiConnectionTestResultDto> {
    const startedAt = Date.now();
    const resolved = await this.aiConfigService.resolveDraftOrSavedCredentialsForTest(
      tenantId,
      input,
    );

    const adapter = this.providerFactory.create(
      resolved.provider,
      resolved.apiKey ?? '',
      resolved.baseUrl,
    );
    try {
      await adapter.ping(resolved.model, Math.min(this.timeoutMs, 15_000));
      const latencyMs = Date.now() - startedAt;

      await Promise.all([
        this.aiUsageService.recordEvent({
          tenantId,
          featureSource: AiFeatureSource.ConnectionTest,
          mode: resolved.mode,
          provider: resolved.provider,
          model: resolved.model,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          latencyMs,
          outcome: AiUsageOutcome.Success,
          actorUserId,
          requestId: requestId ?? null,
        }),
        this.auditService.record({
          action: AuditAction.AiConfigConnectionTested,
          outcome: AuditOutcome.success,
          tenantId,
          actorUserId,
          targetType: 'tenant_ai_config',
          requestId: requestId ?? null,
          metadata: {
            mode: resolved.mode,
            provider: resolved.provider,
            model: resolved.model,
            latencyMs,
          },
        }),
      ]);

      return {
        ok: true,
        mode: resolved.mode,
        provider: resolved.provider,
        model: resolved.model,
        latencyMs,
        outcome: AiUsageOutcome.Success,
        errorCode: null,
      };
    } catch (err: unknown) {
      const normalized: AiExecutionError = normalizeAiError(err);
      const latencyMs = Date.now() - startedAt;

      await Promise.all([
        this.aiUsageService.recordEvent({
          tenantId,
          featureSource: AiFeatureSource.ConnectionTest,
          mode: resolved.mode,
          provider: resolved.provider,
          model: resolved.model,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          latencyMs,
          outcome: normalized.outcome,
          errorCode: normalized.errorCode,
          actorUserId,
          requestId: requestId ?? null,
        }),
        this.auditService.record({
          action: AuditAction.AiConfigConnectionTested,
          outcome: AuditOutcome.failure,
          tenantId,
          actorUserId,
          targetType: 'tenant_ai_config',
          requestId: requestId ?? null,
          metadata: {
            mode: resolved.mode,
            provider: resolved.provider,
            model: resolved.model,
            outcome: normalized.outcome,
            errorCode: normalized.errorCode,
          },
        }),
      ]);

      return {
        ok: false,
        mode: resolved.mode,
        provider: resolved.provider,
        model: resolved.model,
        latencyMs,
        outcome: normalized.outcome,
        errorCode: normalized.errorCode,
      };
    }
  }
}
