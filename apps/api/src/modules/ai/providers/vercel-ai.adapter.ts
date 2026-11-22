import { Logger } from '@nestjs/common';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { AiProviderId } from '@repix/contracts';
import {
  generateText,
  jsonSchema,
  streamText,
  tool,
  type LanguageModel,
  type ModelMessage,
  type ToolSet,
} from 'ai';
import { normalizeAiError } from '../ai-error-normalizer.js';
import {
  AiChatMessage,
  AiProviderPort,
  AiRawProviderRequest,
  AiRawProviderResult,
  AiRawStreamChunk,
  AiToolCall,
  AiToolDefinition,
} from '../ai-provider.port.js';

function createLanguageModel(
  provider: AiProviderId,
  apiKey: string,
  model: string,
  baseUrl?: string | null,
): LanguageModel {
  switch (provider) {
    case AiProviderId.Gemini: {
      const google = createGoogleGenerativeAI({ apiKey });
      return google(model);
    }
    case AiProviderId.OpenAi: {
      const openai = createOpenAI({ apiKey });
      return openai(model);
    }
    case AiProviderId.Anthropic: {
      const anthropic = createAnthropic({ apiKey });
      return anthropic(model);
    }
    case AiProviderId.OpenAiCompatible: {
      const openaiCompatible = createOpenAI({
        apiKey: apiKey || 'self-hosted',
        ...(baseUrl ? { baseURL: baseUrl } : {}),
      });
      return openaiCompatible.chat(model);
    }
    default: {
      const exhaustive: never = provider;
      throw new Error(`Unsupported AI provider: ${String(exhaustive)}`);
    }
  }
}

export function extractPromptForSdk(messages: AiChatMessage[]): {
  instructions: string | undefined;
  messages: ModelMessage[];
} {
  const systemParts: string[] = [];
  const sdkMessages: ModelMessage[] = [];

  for (const msg of messages) {
    switch (msg.role) {
      case 'system': {
        if (msg.content.trim().length > 0) {
          systemParts.push(msg.content);
        }
        break;
      }
      case 'user':
        sdkMessages.push({ role: 'user', content: msg.content });
        break;
      case 'assistant': {
        if (msg.toolCalls && msg.toolCalls.length > 0) {
          sdkMessages.push({
            role: 'assistant',
            content: [
              ...(msg.content.length > 0 ? [{ type: 'text' as const, text: msg.content }] : []),
              ...msg.toolCalls.map((call) => ({
                type: 'tool-call' as const,
                toolCallId: call.id,
                toolName: call.name,
                input: call.arguments,
              })),
            ],
          });
        } else {
          sdkMessages.push({ role: 'assistant', content: msg.content });
        }
        break;
      }
      case 'tool':
        sdkMessages.push({
          role: 'tool',
          content: [
            {
              type: 'tool-result',
              toolCallId: msg.toolCallId ?? '',
              toolName: msg.toolName ?? '',
              output: { type: 'text', value: msg.content },
            },
          ],
        });
        break;
      default: {
        const exhaustive: never = msg.role;
        throw new Error(`Unsupported message role: ${String(exhaustive)}`);
      }
    }
  }

  return {
    instructions: systemParts.length > 0 ? systemParts.join('\n\n') : undefined,
    messages: sdkMessages,
  };
}

export function mapMessagesToSdk(messages: AiChatMessage[]): ModelMessage[] {
  return extractPromptForSdk(messages).messages;
}

export function mapToolsToSdk(tools: AiToolDefinition[] | undefined): ToolSet | undefined {
  if (!tools || tools.length === 0) {
    return undefined;
  }
  const toolSet: ToolSet = {};
  for (const def of tools) {
    toolSet[def.name] = tool({
      description: def.description,
      inputSchema: jsonSchema(def.inputSchema),
    });
  }
  return toolSet;
}

export function normalizeFinishReason(reason: string): 'stop' | 'tool_calls' | 'length' | 'error' {
  switch (reason) {
    case 'tool-calls':
      return 'tool_calls';
    case 'length':
      return 'length';
    case 'error':
      return 'error';
    default:
      return 'stop';
  }
}

function normalizeToolArgs(input: unknown): Record<string, unknown> {
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    return Object.fromEntries(Object.entries(input));
  }
  return {};
}

type SdkProviderOptions = Parameters<typeof generateText>[0]['providerOptions'];

export interface SdkGenerateOptions {
  model: LanguageModel;
  instructions?: string;
  messages: ModelMessage[];
  tools?: ToolSet;
  maxOutputTokens?: number;
  temperature?: number;
  maxRetries?: number;
  providerOptions?: SdkProviderOptions;
  abortSignal: AbortSignal;
}

function buildProviderOptions(provider: AiProviderId, model: string): SdkProviderOptions {
  if (provider === AiProviderId.Gemini && model.startsWith('gemini-3')) {
    return {
      google: {
        thinkingConfig: { thinkingLevel: 'minimal' },
      },
    };
  }
  return undefined;
}

function shouldPassTemperature(provider: AiProviderId, model: string): boolean {
  // Gemini 3.5+ / 3.8+ models control determinism via thinkingLevel and ignore/deprecate temperature
  if (provider === AiProviderId.Gemini && model.startsWith('gemini-3')) {
    return false;
  }
  return true;
}

export interface SdkGenerateResponse {
  text: string;
  toolCalls: ReadonlyArray<{ toolCallId: string; toolName: string; input: unknown }>;
  finishReason: string;
  usage: {
    inputTokens: number | undefined;
    outputTokens: number | undefined;
    totalTokens: number | undefined;
  };
}

export type SdkStreamPart =
  | { type: 'text-delta'; text: string }
  | { type: 'tool-call'; toolCallId: string; toolName: string; input: unknown }
  | { type: 'error'; error: unknown }
  | { type: string };

export interface SdkStreamResponse {
  fullStream: AsyncIterable<SdkStreamPart>;
  usage: PromiseLike<{
    inputTokens: number | undefined;
    outputTokens: number | undefined;
    totalTokens: number | undefined;
  }>;
  finishReason: PromiseLike<string>;
}

export interface VercelAiSdkDeps {
  generateText: (options: SdkGenerateOptions) => Promise<SdkGenerateResponse>;
  streamText: (options: SdkGenerateOptions) => SdkStreamResponse;
  createModel: (
    provider: AiProviderId,
    apiKey: string,
    model: string,
    baseUrl?: string | null,
  ) => LanguageModel;
}

const DEFAULT_SDK_DEPS: VercelAiSdkDeps = {
  generateText: (options) => generateText(options),
  streamText: (options) => streamText(options),
  createModel: createLanguageModel,
};

/**
 * Multi-provider `AiProviderPort` adapter backed by Vercel AI SDK (`ADR-0003`).
 * No `@ai-sdk/*` or `ai` types are exposed outside `apps/api/src/modules/ai/`.
 */
export class VercelAiAdapter implements AiProviderPort {
  private readonly logger = new Logger(VercelAiAdapter.name);

  constructor(
    private readonly provider: AiProviderId,
    private readonly apiKey: string,
    private readonly deps: VercelAiSdkDeps = DEFAULT_SDK_DEPS,
    private readonly baseUrl?: string | null,
  ) {}

  private logSafeError(model: string, error: unknown): void {
    const errName = error instanceof Error ? error.name : typeof error;
    const rawMsg = error instanceof Error ? error.message : String(error);
    const statusCode =
      error && typeof error === 'object' && 'statusCode' in error
        ? String(error.statusCode)
        : undefined;
    const responseBody =
      error &&
      typeof error === 'object' &&
      'responseBody' in error &&
      typeof error.responseBody === 'string'
        ? error.responseBody
        : undefined;
    const scrub = (text: string): string =>
      this.apiKey ? text.split(this.apiKey).join('[REDACTED]') : text;
    this.logger.warn({
      provider: this.provider,
      model,
      errName,
      statusCode,
      reason: scrub(rawMsg).slice(0, 300),
      ...(responseBody ? { responseBody: scrub(responseBody).slice(0, 300) } : {}),
      msg: 'AI SDK call failed',
    });
  }

  async generate(request: AiRawProviderRequest): Promise<AiRawProviderResult> {
    try {
      const model = this.deps.createModel(this.provider, this.apiKey, request.model, this.baseUrl);
      const tools = mapToolsToSdk(request.tools);
      const prompt = extractPromptForSdk(request.messages);
      const providerOptions = buildProviderOptions(this.provider, request.model);
      const passTemperature =
        request.temperature !== undefined && shouldPassTemperature(this.provider, request.model);
      const response = await this.deps.generateText({
        model,
        ...(prompt.instructions ? { instructions: prompt.instructions } : {}),
        messages: prompt.messages,
        ...(tools ? { tools } : {}),
        ...(request.maxOutputTokens !== undefined
          ? { maxOutputTokens: request.maxOutputTokens }
          : {}),
        ...(passTemperature ? { temperature: request.temperature } : {}),
        ...(providerOptions ? { providerOptions } : {}),
        maxRetries: 1,
        abortSignal: AbortSignal.timeout(request.timeoutMs),
      });

      const promptTokens = response.usage.inputTokens ?? 0;
      const completionTokens = response.usage.outputTokens ?? 0;
      const totalTokens = response.usage.totalTokens ?? promptTokens + completionTokens;
      const toolCalls: AiToolCall[] = response.toolCalls.map((call) => ({
        id: call.toolCallId,
        name: call.toolName,
        arguments: normalizeToolArgs(call.input),
      }));

      return {
        text: response.text,
        toolCalls,
        finishReason: normalizeFinishReason(response.finishReason),
        promptTokens,
        completionTokens,
        totalTokens,
      };
    } catch (error: unknown) {
      this.logSafeError(request.model, error);
      throw normalizeAiError(error);
    }
  }

  async *stream(request: AiRawProviderRequest): AsyncIterable<AiRawStreamChunk> {
    try {
      const model = this.deps.createModel(this.provider, this.apiKey, request.model, this.baseUrl);
      const tools = mapToolsToSdk(request.tools);
      const prompt = extractPromptForSdk(request.messages);
      const providerOptions = buildProviderOptions(this.provider, request.model);
      const passTemperature =
        request.temperature !== undefined && shouldPassTemperature(this.provider, request.model);
      const result = this.deps.streamText({
        model,
        ...(prompt.instructions ? { instructions: prompt.instructions } : {}),
        messages: prompt.messages,
        ...(tools ? { tools } : {}),
        ...(request.maxOutputTokens !== undefined
          ? { maxOutputTokens: request.maxOutputTokens }
          : {}),
        ...(passTemperature ? { temperature: request.temperature } : {}),
        ...(providerOptions ? { providerOptions } : {}),
        maxRetries: 1,
        abortSignal: AbortSignal.timeout(request.timeoutMs),
      });

      let fullText = '';
      const collectedToolCalls: AiToolCall[] = [];

      for await (const part of result.fullStream) {
        if (part.type === 'text-delta' && 'text' in part && typeof part.text === 'string') {
          fullText += part.text;
          yield { type: 'text_delta', delta: part.text };
        } else if (
          part.type === 'tool-call' &&
          'toolCallId' in part &&
          typeof part.toolCallId === 'string' &&
          'toolName' in part &&
          typeof part.toolName === 'string' &&
          'input' in part
        ) {
          const call: AiToolCall = {
            id: part.toolCallId,
            name: part.toolName,
            arguments: normalizeToolArgs(part.input),
          };
          collectedToolCalls.push(call);
          yield { type: 'tool_call', toolCall: call };
        } else if (part.type === 'error' && 'error' in part) {
          throw normalizeAiError(part.error);
        }
      }

      const [usage, finishReason] = await Promise.all([result.usage, result.finishReason]);
      const promptTokens = usage.inputTokens ?? 0;
      const completionTokens = usage.outputTokens ?? 0;
      const totalTokens = usage.totalTokens ?? promptTokens + completionTokens;

      yield {
        type: 'completed',
        result: {
          text: fullText,
          toolCalls: collectedToolCalls,
          finishReason: normalizeFinishReason(finishReason),
          promptTokens,
          completionTokens,
          totalTokens,
        },
      };
    } catch (error: unknown) {
      this.logSafeError(request.model, error);
      throw normalizeAiError(error);
    }
  }

  async ping(model: string, timeoutMs: number): Promise<void> {
    await this.generate({
      model,
      messages: [{ role: 'user', content: 'Reply with OK.' }],
      maxOutputTokens: 64,
      temperature: 0,
      timeoutMs,
    });
  }
}
