import { AiProviderId, AiUsageOutcome } from '@repix/contracts';
import type { LanguageModel } from 'ai';
import { vi } from 'vitest';
import { AiExecutionError } from '../ai-provider.port.js';
import {
  extractPromptForSdk,
  mapMessagesToSdk,
  mapToolsToSdk,
  normalizeFinishReason,
  VercelAiAdapter,
  type SdkStreamPart,
  type VercelAiSdkDeps,
} from './vercel-ai.adapter.js';

const FAKE_MODEL: LanguageModel = 'stub-model';

function createFakeStream(): AsyncIterable<SdkStreamPart> {
  const parts: SdkStreamPart[] = [
    { type: 'text-delta', text: 'مرحباً ' },
    { type: 'text-delta', text: 'بك' },
    {
      type: 'tool-call',
      toolCallId: 'call_2',
      toolName: 'get_invoice',
      input: { invoiceId: 'INV-9' },
    },
  ];
  return {
    [Symbol.asyncIterator]() {
      let index = 0;
      return {
        next() {
          const item = parts[index];
          index += 1;
          if (item === undefined) {
            return Promise.resolve({ done: true as const, value: undefined });
          }
          return Promise.resolve({ done: false as const, value: item });
        },
      };
    },
  };
}

function createStubDeps(overrides?: Partial<VercelAiSdkDeps>): VercelAiSdkDeps {
  return {
    createModel: vi.fn<VercelAiSdkDeps['createModel']>().mockReturnValue(FAKE_MODEL),
    generateText: vi.fn<VercelAiSdkDeps['generateText']>(),
    streamText: vi.fn<VercelAiSdkDeps['streamText']>(),
    ...overrides,
  };
}

describe('VercelAiAdapter', () => {
  it.each([AiProviderId.Gemini, AiProviderId.OpenAi, AiProviderId.Anthropic])(
    'produces identical normalized generate() output for provider %s',
    async (provider) => {
      const deps = createStubDeps({
        generateText: vi.fn<VercelAiSdkDeps['generateText']>().mockResolvedValue({
          text: 'Searching customer...',
          toolCalls: [
            {
              toolCallId: 'call_1',
              toolName: 'search_customers',
              input: { query: 'شركة النور' },
            },
          ],
          finishReason: 'tool-calls',
          usage: { inputTokens: 120, outputTokens: 45, totalTokens: 165 },
        }),
      });

      const adapter = new VercelAiAdapter(provider, 'sk-secret-key-1234', deps);
      const result = await adapter.generate({
        model: 'test-model',
        messages: [{ role: 'user', content: 'دور على شركة النور' }],
        tools: [
          {
            name: 'search_customers',
            description: 'Search customers',
            inputSchema: {
              type: 'object',
              properties: { query: { type: 'string' } },
              required: ['query'],
            },
          },
        ],
        timeoutMs: 15_000,
      });

      expect(deps.createModel).toHaveBeenCalledWith(
        provider,
        'sk-secret-key-1234',
        'test-model',
        undefined,
      );
      expect(result).toEqual({
        text: 'Searching customer...',
        toolCalls: [
          {
            id: 'call_1',
            name: 'search_customers',
            arguments: { query: 'شركة النور' },
          },
        ],
        finishReason: 'tool_calls',
        promptTokens: 120,
        completionTokens: 45,
        totalTokens: 165,
      });
    },
  );

  it('streams text deltas, tool calls, and final completed usage uniformly', async () => {
    const deps = createStubDeps({
      streamText: vi.fn<VercelAiSdkDeps['streamText']>().mockReturnValue({
        fullStream: createFakeStream(),
        usage: Promise.resolve({ inputTokens: 50, outputTokens: 25, totalTokens: 75 }),
        finishReason: Promise.resolve('tool-calls'),
      }),
    });

    const adapter = new VercelAiAdapter(AiProviderId.OpenAi, 'sk-test-key', deps);
    const events = [];
    for await (const chunk of adapter.stream({
      model: 'gpt-4.1-mini',
      messages: [{ role: 'user', content: 'هات فاتورة INV-9' }],
      timeoutMs: 10_000,
    })) {
      events.push(chunk);
    }

    expect(events).toEqual([
      { type: 'text_delta', delta: 'مرحباً ' },
      { type: 'text_delta', delta: 'بك' },
      {
        type: 'tool_call',
        toolCall: { id: 'call_2', name: 'get_invoice', arguments: { invoiceId: 'INV-9' } },
      },
      {
        type: 'completed',
        result: {
          text: 'مرحباً بك',
          toolCalls: [{ id: 'call_2', name: 'get_invoice', arguments: { invoiceId: 'INV-9' } }],
          finishReason: 'tool_calls',
          promptTokens: 50,
          completionTokens: 25,
          totalTokens: 75,
        },
      },
    ]);
  });

  it('normalizes vendor 401 errors without leaking the API key', async () => {
    const deps = createStubDeps({
      generateText: vi
        .fn<VercelAiSdkDeps['generateText']>()
        .mockRejectedValue(
          Object.assign(new Error('Invalid key sk-very-secret-9999'), { statusCode: 401 }),
        ),
    });
    const adapter = new VercelAiAdapter(AiProviderId.Anthropic, 'sk-very-secret-9999', deps);

    let caught: unknown = null;
    try {
      await adapter.ping('claude-haiku-4-5', 5_000);
    } catch (error: unknown) {
      caught = error;
    }

    if (!(caught instanceof AiExecutionError)) {
      throw new Error('Expected AiExecutionError');
    }
    expect(caught.outcome).toBe(AiUsageOutcome.AuthError);
    expect(caught.message).not.toContain('sk-very-secret-9999');
  });

  it('extracts system messages to instructions (AI SDK v7 requirement) and maps messages, tools, and finish reasons cleanly', () => {
    const prompt = extractPromptForSdk([
      { role: 'system', content: 'Be safe' },
      { role: 'user', content: 'Hi' },
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'c1', name: 'lookup', arguments: { q: 'x' } }],
      },
      { role: 'tool', toolCallId: 'c1', toolName: 'lookup', content: '{"id":"1"}' },
    ]);
    expect(prompt.instructions).toBe('Be safe');
    expect(prompt.messages).toHaveLength(3);
    expect(prompt.messages.every((m) => m.role !== 'system')).toBe(true);
    expect(mapMessagesToSdk([{ role: 'user', content: 'Hi' }])).toHaveLength(1);
    expect(mapToolsToSdk(undefined)).toBeUndefined();
    expect(normalizeFinishReason('length')).toBe('length');
    expect(normalizeFinishReason('error')).toBe('error');
    expect(normalizeFinishReason('stop')).toBe('stop');
  });

  it('configures minimal thinkingLevel and omits deprecated temperature for gemini-3.x models with maxRetries=1', async () => {
    const generateText = vi.fn<VercelAiSdkDeps['generateText']>().mockResolvedValue({
      text: 'OK',
      toolCalls: [],
      finishReason: 'stop',
      usage: { inputTokens: 10, outputTokens: 2, totalTokens: 12 },
    });
    const adapter = new VercelAiAdapter(
      AiProviderId.Gemini,
      'sk-test-key',
      createStubDeps({ generateText }),
    );

    await adapter.generate({
      model: 'gemini-3.8-flash',
      messages: [
        { role: 'system', content: 'System prompt' },
        { role: 'user', content: 'Hi' },
      ],
      temperature: 0.2,
      timeoutMs: 10_000,
    });

    expect(generateText).toHaveBeenCalledWith(
      expect.objectContaining({
        instructions: 'System prompt',
        maxRetries: 1,
        providerOptions: { google: { thinkingConfig: { thinkingLevel: 'minimal' } } },
      }),
    );
    const callArg = generateText.mock.calls[0]?.[0];
    expect(callArg).not.toHaveProperty('temperature');
  });
});
