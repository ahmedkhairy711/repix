/* oxlint-disable eslint/no-underscore-dangle -- Prisma aggregate/groupBy result keys use `_sum`, `_count`, and `_all`. */
import { BadRequestException, Injectable } from '@nestjs/common';
import {
  AI_QUOTA_WARNING_THRESHOLD_PERCENT,
  AiConfigMode,
  AiFeatureSource,
  AiProviderId,
  AiQuotaStatus,
  AiUsageBreakdownItemDto,
  AiUsageOutcome,
  AuthErrorCode,
  MonthlyAiUsageSummaryDto,
} from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { AiConfigService } from './ai-config.service.js';
import { estimateAiCostMicroUsd, microUsdToUsd } from './ai-cost.util.js';
import { AiExecutionError } from './ai-provider.port.js';

export interface RecordAiUsageParams {
  tenantId: string;
  featureSource: AiFeatureSource;
  mode: AiConfigMode;
  provider: AiProviderId;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  outcome: AiUsageOutcome;
  errorCode?: string | null;
  actorUserId?: string | null;
  requestId?: string | null;
}

const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function resolveUtcMonthBounds(month?: string): {
  monthKey: string;
  start: Date;
  end: Date;
} {
  if (month === undefined || month.trim().length === 0) {
    const now = new Date();
    const year = now.getUTCFullYear();
    const monthIndex = now.getUTCMonth();
    const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    return {
      monthKey,
      start: new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0, 0)),
      end: new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0, 0)),
    };
  }

  const match = MONTH_PATTERN.exec(month.trim());
  if (!match || match[1] === undefined || match[2] === undefined) {
    throw new BadRequestException({
      code: AuthErrorCode.ValidationError,
      message: 'month must be in YYYY-MM UTC format',
    });
  }

  const year = Number(match[1]);
  const monthNum = Number(match[2]);
  return {
    monthKey: `${match[1]}-${match[2]}`,
    start: new Date(Date.UTC(year, monthNum - 1, 1, 0, 0, 0, 0)),
    end: new Date(Date.UTC(year, monthNum, 1, 0, 0, 0, 0)),
  };
}

export function computeQuotaStatus(
  totalTokens: number,
  limit: number,
): {
  percentUsed: number;
  quotaStatus: AiQuotaStatus;
} {
  const safeLimit = Math.max(1, limit);
  const rawPercent = (totalTokens / safeLimit) * 100;
  const percentUsed = Math.round(rawPercent * 10) / 10;
  if (totalTokens >= safeLimit) {
    return { percentUsed, quotaStatus: AiQuotaStatus.Exceeded };
  }
  if (percentUsed >= AI_QUOTA_WARNING_THRESHOLD_PERCENT) {
    return { percentUsed, quotaStatus: AiQuotaStatus.Warning };
  }
  return { percentUsed, quotaStatus: AiQuotaStatus.Ok };
}

@Injectable()
export class AiUsageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aiConfigService: AiConfigService,
  ) {}

  async recordEvent(params: RecordAiUsageParams): Promise<number> {
    const promptTokens = Math.max(0, Math.trunc(params.promptTokens));
    const completionTokens = Math.max(0, Math.trunc(params.completionTokens));
    const totalTokens = Math.max(0, Math.trunc(params.totalTokens));
    const estimatedCostMicroUsd = estimateAiCostMicroUsd(
      params.provider,
      params.model,
      promptTokens,
      completionTokens,
    );

    await this.prisma.aiUsageEvent.create({
      data: {
        tenantId: params.tenantId,
        featureSource: params.featureSource,
        mode: params.mode,
        provider: params.provider,
        model: params.model,
        promptTokens,
        completionTokens,
        totalTokens,
        estimatedCostMicroUsd,
        latencyMs: Math.max(0, Math.trunc(params.latencyMs)),
        outcome: params.outcome,
        errorCode: params.errorCode ?? null,
        actorUserId: params.actorUserId ?? null,
        requestId: params.requestId ?? null,
      },
    });

    return estimatedCostMicroUsd;
  }

  async getCurrentMonthTotalTokens(tenantId: string): Promise<number> {
    const { start, end } = resolveUtcMonthBounds();
    const aggregate = await this.prisma.aiUsageEvent.aggregate({
      where: {
        tenantId,
        createdAt: { gte: start, lt: end },
      },
      _sum: { totalTokens: true },
    });
    return aggregate._sum.totalTokens ?? 0;
  }

  async assertWithinMonthlyQuota(tenantId: string, monthlyTokenLimit?: number): Promise<void> {
    const limit = monthlyTokenLimit ?? (await this.aiConfigService.getMonthlyTokenLimit(tenantId));
    const used = await this.getCurrentMonthTotalTokens(tenantId);
    if (used >= limit) {
      throw new AiExecutionError(
        AiUsageOutcome.QuotaExceeded,
        AuthErrorCode.AiQuotaExceeded,
        'Workspace monthly AI token quota has been reached',
      );
    }
  }

  async getMonthlySummary(tenantId: string, month?: string): Promise<MonthlyAiUsageSummaryDto> {
    const { monthKey, start, end } = resolveUtcMonthBounds(month);
    const [monthlyTokenLimit, totals, successCount, grouped] = await Promise.all([
      this.aiConfigService.getMonthlyTokenLimit(tenantId),
      this.prisma.aiUsageEvent.aggregate({
        where: { tenantId, createdAt: { gte: start, lt: end } },
        _count: { _all: true },
        _sum: {
          promptTokens: true,
          completionTokens: true,
          totalTokens: true,
          estimatedCostMicroUsd: true,
        },
      }),
      this.prisma.aiUsageEvent.count({
        where: {
          tenantId,
          createdAt: { gte: start, lt: end },
          outcome: AiUsageOutcome.Success,
        },
      }),
      this.prisma.aiUsageEvent.groupBy({
        by: ['featureSource', 'mode'],
        where: { tenantId, createdAt: { gte: start, lt: end } },
        _count: { _all: true },
        _sum: { totalTokens: true, estimatedCostMicroUsd: true },
      }),
    ]);

    const totalRequests = totals._count._all;
    const totalTokens = totals._sum.totalTokens ?? 0;
    const promptTokens = totals._sum.promptTokens ?? 0;
    const completionTokens = totals._sum.completionTokens ?? 0;
    const totalMicroUsd = totals._sum.estimatedCostMicroUsd ?? 0;
    const { percentUsed, quotaStatus } = computeQuotaStatus(totalTokens, monthlyTokenLimit);

    const breakdown: AiUsageBreakdownItemDto[] = grouped
      .map((row) => ({
        featureSource: row.featureSource,
        mode: row.mode,
        requests: row._count._all,
        totalTokens: row._sum.totalTokens ?? 0,
        estimatedCostUsd: microUsdToUsd(row._sum.estimatedCostMicroUsd ?? 0),
      }))
      .toSorted((a, b) => b.totalTokens - a.totalTokens);

    return {
      month: monthKey,
      totalRequests,
      successfulRequests: successCount,
      failedRequests: Math.max(0, totalRequests - successCount),
      promptTokens,
      completionTokens,
      totalTokens,
      monthlyTokenLimit,
      percentUsed,
      quotaStatus,
      estimatedCostUsd: microUsdToUsd(totalMicroUsd),
      breakdown,
    };
  }
}
