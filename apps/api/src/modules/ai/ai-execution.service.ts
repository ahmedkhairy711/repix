import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AiConfigMode,
  AiConnectionTestResultDto,
  AiFeatureSource,
  AiProviderId,
  AiUsageOutcome,
  TestAiConnectionInput,
} from '@repix/contracts';
import type { Env } from '../../config/env.validation.js';
import { AuditOutcome } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { AiConfigService, type ResolvedAiCredentials } from './ai-config.service.js';
import { normalizeAiError } from './ai-error-normalizer.js';
import {
  shouldAttemptManagedFailover,
  type ManagedCredentialsCandidate,
} from './ai-managed-profiles.js';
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
    const primary = await this.aiConfigService.resolveCredentialsForExecution(request.tenantId);
    await this.assertQuotaOrRecord(request, primary, startedAt);
    const candidates = this.buildExecutionCandidates(primary);
    return this.executeGenerateWithFailover(request, primary.mode, candidates, 0, startedAt);
  }

  async *stream(request: AiGenerateRequest): AsyncIterable<AiStreamEvent> {
    const startedAt = Date.now();
    const primary = await this.aiConfigService.resolveCredentialsForExecution(request.tenantId);
    await this.assertQuotaOrRecord(request, primary, startedAt);
    const candidates = this.buildExecutionCandidates(primary);
    yield* this.executeStreamWithFailover(request, primary.mode, candidates, 0, startedAt);
  }

  private buildExecutionCandidates(primary: ResolvedAiCredentials): ManagedCredentialsCandidate[] {
    const base: ManagedCredentialsCandidate = {
      provider: primary.provider,
      model: primary.model,
      baseUrl: primary.baseUrl,
      apiKey: primary.apiKey,
    };
    if (primary.mode !== AiConfigMode.Managed) {
      return [base];
    }
    return [base, ...this.aiConfigService.resolveManagedFallbackCandidates(base)];
  }

  private async assertQuotaOrRecord(
    request: AiGenerateRequest,
    creds: ResolvedAiCredentials,
    startedAt: number,
  ): Promise<void> {
    try {
      await this.aiUsageService.assertWithinMonthlyQuota(request.tenantId, creds.monthlyTokenLimit);
    } catch (err: unknown) {
      const normalized = normalizeAiError(err);
      await this.recordFailedEvent(
        request,
        creds.mode,
        creds.provider,
        creds.model,
        Date.now() - startedAt,
        normalized,
      );
      throw normalized;
    }
  }

  private async executeGenerateWithFailover(
    request: AiGenerateRequest,
    mode: AiConfigMode,
    candidates: readonly ManagedCredentialsCandidate[],
    index: number,
    startedAt: number,
  ): Promise<AiGenerateResult> {
    const candidate = candidates[index];
    if (!candidate) {
      throw normalizeAiError(new Error('No AI execution candidate available'));
    }

    const adapter = this.providerFactory.create(
      candidate.provider,
      candidate.apiKey,
      candidate.baseUrl,
    );
    try {
      const raw = await adapter.generate({
        model: candidate.model,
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
        mode,
        provider: candidate.provider,
        model: candidate.model,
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
        provider: candidate.provider,
        model: candidate.model,
        mode,
        latencyMs,
      };
    } catch (err: unknown) {
      const normalized = normalizeAiError(err);
      const next = candidates[index + 1];
      if (
        mode === AiConfigMode.Managed &&
        next &&
        shouldAttemptManagedFailover(normalized.outcome, next.provider !== candidate.provider)
      ) {
        this.logger.warn(
          {
            tenantId: request.tenantId,
            fromProvider: candidate.provider,
            fromModel: candidate.model,
            toProvider: next.provider,
            toModel: next.model,
            outcome: normalized.outcome,
          },
          'AI managed generate failed; failing over to next candidate',
        );
        return this.executeGenerateWithFailover(request, mode, candidates, index + 1, startedAt);
      }

      const latencyMs = Date.now() - startedAt;
      await this.recordFailedEvent(
        request,
        mode,
        candidate.provider,
        candidate.model,
        latencyMs,
        normalized,
      );
      this.logger.warn(
        {
          tenantId: request.tenantId,
          provider: candidate.provider,
          model: candidate.model,
          outcome: normalized.outcome,
          errorCode: normalized.errorCode,
          latencyMs,
        },
        'AI generate execution failed',
      );
      throw normalized;
    }
  }

  private async *executeStreamWithFailover(
    request: AiGenerateRequest,
    mode: AiConfigMode,
    candidates: readonly ManagedCredentialsCandidate[],
    index: number,
    startedAt: number,
  ): AsyncIterable<AiStreamEvent> {
    const candidate = candidates[index];
    if (!candidate) {
      throw normalizeAiError(new Error('No AI execution candidate available'));
    }

    const adapter = this.providerFactory.create(
      candidate.provider,
      candidate.apiKey,
      candidate.baseUrl,
    );
    let emittedOutput = false;
    try {
      for await (const chunk of adapter.stream({
        model: candidate.model,
        messages: request.messages,
        ...(request.tools ? { tools: request.tools } : {}),
        ...(request.maxOutputTokens !== undefined
          ? { maxOutputTokens: request.maxOutputTokens }
          : {}),
        ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
        timeoutMs: this.timeoutMs,
      })) {
        if (chunk.type === 'text_delta' || chunk.type === 'tool_call') {
          emittedOutput = true;
          yield chunk;
        } else {
          const latencyMs = Date.now() - startedAt;
          const estimatedCostMicroUsd = await this.aiUsageService.recordEvent({
            tenantId: request.tenantId,
            featureSource: request.featureSource,
            mode,
            provider: candidate.provider,
            model: candidate.model,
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
              provider: candidate.provider,
              model: candidate.model,
              mode,
              latencyMs,
            },
          };
        }
      }
    } catch (err: unknown) {
      const normalized = normalizeAiError(err);
      const next = candidates[index + 1];
      if (
        !emittedOutput &&
        mode === AiConfigMode.Managed &&
        next &&
        shouldAttemptManagedFailover(normalized.outcome, next.provider !== candidate.provider)
      ) {
        this.logger.warn(
          {
            tenantId: request.tenantId,
            fromProvider: candidate.provider,
            fromModel: candidate.model,
            toProvider: next.provider,
            toModel: next.model,
            outcome: normalized.outcome,
          },
          'AI managed stream failed before output; failing over to next candidate',
        );
        yield* this.executeStreamWithFailover(request, mode, candidates, index + 1, startedAt);
        return;
      }

      const latencyMs = Date.now() - startedAt;
      await this.recordFailedEvent(
        request,
        mode,
        candidate.provider,
        candidate.model,
        latencyMs,
        normalized,
      );
      throw normalized;
    }
  }

  private async recordFailedEvent(
    request: AiGenerateRequest,
    mode: AiConfigMode,
    provider: AiProviderId,
    model: string,
    latencyMs: number,
    normalized: AiExecutionError,
  ): Promise<void> {
    await this.aiUsageService.recordEvent({
      tenantId: request.tenantId,
      featureSource: request.featureSource,
      mode,
      provider,
      model,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      latencyMs,
      outcome: normalized.outcome,
      errorCode: normalized.errorCode,
      actorUserId: request.actorUserId ?? null,
      requestId: request.requestId ?? null,
    });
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
