import { AiProviderId, findAiModel } from '@repix/contracts';

const MICRO_USD_PER_USD = 1_000_000;

/**
 * Estimates cost in integer micro-USD (`1 USD = 1_000_000 microUsd`) to avoid
 * floating-point drift across monthly PostgreSQL aggregations.
 */
export function estimateAiCostMicroUsd(
  provider: AiProviderId,
  model: string,
  promptTokens: number,
  completionTokens: number,
): number {
  const entry = findAiModel(provider, model);
  if (!entry) {
    return 0;
  }
  const safePrompt = Math.max(0, Math.trunc(promptTokens));
  const safeCompletion = Math.max(0, Math.trunc(completionTokens));
  // inputUsdPerMillion * (tokens / 1_000_000) * 1_000_000 = inputUsdPerMillion * tokens
  const exactMicroUsd =
    safePrompt * entry.inputUsdPerMillion + safeCompletion * entry.outputUsdPerMillion;
  return Math.round(exactMicroUsd);
}

export function microUsdToUsd(microUsd: number): number {
  return Math.round((microUsd / MICRO_USD_PER_USD) * 1_000_000) / 1_000_000;
}
