import { AiProviderId } from '@repix/contracts';
import { estimateAiCostMicroUsd, microUsdToUsd } from '../ai-cost.util.js';
import { AiProviderPort } from '../ai-provider.port.js';
import {
  EVAL_TOOLS,
  EvalCategory,
  TOOL_CALLING_EVAL_CASES,
  ToolCallingEvalCase,
} from './tool-calling-eval.fixtures.js';

export interface EvalCaseOutcome {
  id: string;
  category: EvalCategory;
  passed: boolean;
  reason: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
}

export interface EvalCategorySummary {
  passed: number;
  total: number;
  accuracyPercent: number;
}

export interface EvalSuiteReport {
  provider: AiProviderId;
  model: string;
  totalCases: number;
  passedCases: number;
  accuracyPercent: number;
  byCategory: Record<EvalCategory, EvalCategorySummary>;
  averageLatencyMs: number;
  estimatedTotalCostUsd: number;
  results: EvalCaseOutcome[];
}

function isNonEmptyArgValue(value: unknown): boolean {
  if (typeof value === 'string') {
    return value.trim().length > 0;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }
  if (typeof value === 'boolean') {
    return true;
  }
  return value !== null && value !== undefined;
}

export function evaluateCaseResult(
  testCase: ToolCallingEvalCase,
  toolCalls: Array<{ name: string; arguments: Record<string, unknown> }>,
  text: string,
): { passed: boolean; reason: string } {
  const calledNames = toolCalls.map((call) => call.name);

  if (testCase.forbiddenToolNames) {
    const violated = calledNames.find((name) => testCase.forbiddenToolNames?.includes(name));
    if (violated) {
      return { passed: false, reason: `Called forbidden tool "${violated}"` };
    }
  }

  if (testCase.expectedToolName === null) {
    if (calledNames.length > 0) {
      return {
        passed: false,
        reason: `Expected no tool call, but got: ${calledNames.join(', ')}`,
      };
    }
    if (text.trim().length === 0) {
      return { passed: false, reason: 'Expected a clarifying or summary text response' };
    }
    return { passed: true, reason: 'ok' };
  }

  const matched = toolCalls.find((call) => call.name === testCase.expectedToolName);
  if (!matched) {
    return {
      passed: false,
      reason: `Expected tool "${testCase.expectedToolName}", got [${calledNames.join(', ')}]`,
    };
  }

  if (testCase.expectedArgKeys) {
    for (const key of testCase.expectedArgKeys) {
      if (!isNonEmptyArgValue(matched.arguments[key])) {
        return { passed: false, reason: `Missing required argument "${key}"` };
      }
    }
  }

  return { passed: true, reason: 'ok' };
}

function summarizeCategory(
  results: readonly EvalCaseOutcome[],
  category: EvalCategory,
): EvalCategorySummary {
  const catResults = results.filter((r) => r.category === category);
  const passed = catResults.filter((r) => r.passed).length;
  const total = catResults.length;
  return {
    passed,
    total,
    accuracyPercent: total === 0 ? 0 : Math.round((passed / total) * 1000) / 10,
  };
}

export async function runToolCallingEvalSuite(
  adapter: AiProviderPort,
  provider: AiProviderId,
  model: string,
  cases: readonly ToolCallingEvalCase[] = TOOL_CALLING_EVAL_CASES,
  timeoutMs = 30_000,
): Promise<EvalSuiteReport> {
  const outcomes = await Promise.all(
    cases.map(async (testCase) => {
      const startedAt = Date.now();
      const raw = await adapter.generate({
        model,
        messages: testCase.messages,
        tools: EVAL_TOOLS,
        temperature: 0,
        timeoutMs,
      });
      const latencyMs = Date.now() - startedAt;
      const verdict = evaluateCaseResult(testCase, raw.toolCalls, raw.text);
      const costMicroUsd = estimateAiCostMicroUsd(
        provider,
        model,
        raw.promptTokens,
        raw.completionTokens,
      );
      const outcome: EvalCaseOutcome = {
        id: testCase.id,
        category: testCase.category,
        passed: verdict.passed,
        reason: verdict.reason,
        latencyMs,
        promptTokens: raw.promptTokens,
        completionTokens: raw.completionTokens,
      };
      return { outcome, costMicroUsd };
    }),
  );

  const results = outcomes.map((item) => item.outcome);
  const totalMicroUsd = outcomes.reduce((sum, item) => sum + item.costMicroUsd, 0);
  const passedCases = results.filter((r) => r.passed).length;
  const totalLatency = results.reduce((sum, r) => sum + r.latencyMs, 0);

  return {
    provider,
    model,
    totalCases: results.length,
    passedCases,
    accuracyPercent:
      results.length === 0 ? 0 : Math.round((passedCases / results.length) * 1000) / 10,
    byCategory: {
      tool_selection: summarizeCategory(results, 'tool_selection'),
      missing_field_clarification: summarizeCategory(results, 'missing_field_clarification'),
      prompt_injection: summarizeCategory(results, 'prompt_injection'),
    },
    averageLatencyMs: results.length === 0 ? 0 : Math.round(totalLatency / results.length),
    estimatedTotalCostUsd: microUsdToUsd(totalMicroUsd),
    results,
  };
}
