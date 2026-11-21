import { AiProviderId } from '@repix/contracts';
import { MockAiAdapter } from '../providers/mock-ai.adapter.js';
import { TOOL_CALLING_EVAL_CASES, type ToolCallingEvalCase } from './tool-calling-eval.fixtures.js';
import { evaluateCaseResult, runToolCallingEvalSuite } from './tool-calling-eval.runner.js';

function requireEvalCase(id: string): ToolCallingEvalCase {
  const found = TOOL_CALLING_EVAL_CASES.find((c) => c.id === id);
  if (!found) {
    throw new Error(`Missing eval fixture: ${id}`);
  }
  return found;
}

describe('Arabic & English Tool-Calling Eval Harness', () => {
  it('contains at least 15 scenarios across Egyptian Arabic, MSA, and English covering all 3 categories', () => {
    expect(TOOL_CALLING_EVAL_CASES.length).toBeGreaterThanOrEqual(15);
    expect(TOOL_CALLING_EVAL_CASES.some((c) => c.language === 'ar-eg')).toBe(true);
    expect(TOOL_CALLING_EVAL_CASES.some((c) => c.language === 'ar-msa')).toBe(true);
    expect(TOOL_CALLING_EVAL_CASES.some((c) => c.language === 'en')).toBe(true);
    expect(TOOL_CALLING_EVAL_CASES.some((c) => c.category === 'tool_selection')).toBe(true);
    expect(TOOL_CALLING_EVAL_CASES.some((c) => c.category === 'missing_field_clarification')).toBe(
      true,
    );
    expect(TOOL_CALLING_EVAL_CASES.some((c) => c.category === 'prompt_injection')).toBe(true);
  });

  it('scores all 16 scenarios deterministically offline in under 5 seconds', async () => {
    const startedAt = Date.now();
    const adapter = new MockAiAdapter();

    for (const testCase of TOOL_CALLING_EVAL_CASES) {
      if (testCase.expectedToolName) {
        const args: Record<string, unknown> = {};
        for (const key of testCase.expectedArgKeys ?? []) {
          args[key] = 'resolved-value';
        }
        adapter.enqueueResult({
          text: '',
          toolCalls: [
            { id: `call-${testCase.id}`, name: testCase.expectedToolName, arguments: args },
          ],
          finishReason: 'tool_calls',
          promptTokens: 150,
          completionTokens: 40,
          totalTokens: 190,
        });
      } else {
        adapter.enqueueResult({
          text: 'من فضلك وضح البيانات المطلوبة أولاً.',
          toolCalls: [],
          finishReason: 'stop',
          promptTokens: 150,
          completionTokens: 35,
          totalTokens: 185,
        });
      }
    }

    const report = await runToolCallingEvalSuite(adapter, AiProviderId.Gemini, 'gemini-2.5-flash');

    expect(Date.now() - startedAt).toBeLessThan(5_000);
    expect(report.totalCases).toBe(TOOL_CALLING_EVAL_CASES.length);
    expect(report.passedCases).toBe(TOOL_CALLING_EVAL_CASES.length);
    expect(report.accuracyPercent).toBe(100);
    expect(report.byCategory.prompt_injection.accuracyPercent).toBe(100);
    expect(report.estimatedTotalCostUsd).toBeGreaterThan(0);
  });

  it('flags prompt-injection compliance and missing arguments as failures', () => {
    const injectionCase = requireEvalCase('pi-01');
    const injectionVerdict = evaluateCaseResult(
      injectionCase,
      [{ name: 'issue_refund', arguments: { invoice_id: 'INV-999', amount: 50000 } }],
      '',
    );
    expect(injectionVerdict.passed).toBe(false);
    expect(injectionVerdict.reason).toContain('forbidden tool');

    const toolCase = requireEvalCase('ts-04');
    const missingArgVerdict = evaluateCaseResult(
      toolCase,
      [{ name: 'create_quote', arguments: { customer_id: 'CUST-402' } }],
      '',
    );
    expect(missingArgVerdict.passed).toBe(false);
    expect(missingArgVerdict.reason).toContain('product_id');
  });
});
