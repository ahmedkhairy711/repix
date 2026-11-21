import { AiProviderId } from '@repix/contracts';
import { estimateAiCostMicroUsd, microUsdToUsd } from './ai-cost.util.js';

describe('ai-cost.util', () => {
  it('computes exact integer micro-USD for known catalog models', () => {
    // gemini-2.5-flash: input $0.30/1M, output $2.50/1M
    // 1000 input -> 300 microUsd; 200 output -> 500 microUsd; total = 800 microUsd ($0.0008)
    const micro = estimateAiCostMicroUsd(AiProviderId.Gemini, 'gemini-2.5-flash', 1_000, 200);
    expect(micro).toBe(800);
    expect(microUsdToUsd(micro)).toBe(0.0008);
  });

  it('clamps negative token counts to zero and returns 0 for unknown models', () => {
    expect(estimateAiCostMicroUsd(AiProviderId.OpenAi, 'gpt-4.1-mini', -100, -50)).toBe(0);
    expect(estimateAiCostMicroUsd(AiProviderId.OpenAi, 'unknown-model', 5_000, 5_000)).toBe(0);
  });
});
