import { AiConfigMode, AiFeatureSource, AiProviderId, AiUsageOutcome } from '@repix/contracts';

export interface AiToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface AiToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolCallId?: string;
  toolName?: string;
  toolCalls?: AiToolCall[];
}

export interface AiGenerateRequest {
  tenantId: string;
  featureSource: AiFeatureSource;
  messages: AiChatMessage[];
  tools?: AiToolDefinition[];
  maxOutputTokens?: number;
  temperature?: number;
  actorUserId?: string;
  requestId?: string;
}

export interface AiRawProviderRequest {
  model: string;
  messages: AiChatMessage[];
  tools?: AiToolDefinition[];
  maxOutputTokens?: number;
  temperature?: number;
  timeoutMs: number;
}

export interface AiRawProviderResult {
  text: string;
  toolCalls: AiToolCall[];
  finishReason: 'stop' | 'tool_calls' | 'length' | 'error';
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export type AiRawStreamChunk =
  | { type: 'text_delta'; delta: string }
  | { type: 'tool_call'; toolCall: AiToolCall }
  | { type: 'completed'; result: AiRawProviderResult };

export interface AiGenerateResult {
  text: string;
  toolCalls: AiToolCall[];
  finishReason: 'stop' | 'tool_calls' | 'length' | 'error';
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    estimatedCostMicroUsd: number;
  };
  provider: AiProviderId;
  model: string;
  mode: AiConfigMode;
  latencyMs: number;
}

export type AiStreamEvent =
  | { type: 'text_delta'; delta: string }
  | { type: 'tool_call'; toolCall: AiToolCall }
  | { type: 'completed'; result: AiGenerateResult };

export interface AiProviderPort {
  generate(request: AiRawProviderRequest): Promise<AiRawProviderResult>;
  stream(request: AiRawProviderRequest): AsyncIterable<AiRawStreamChunk>;
  ping(model: string, timeoutMs: number): Promise<void>;
}

export interface AiProviderFactoryPort {
  create(provider: AiProviderId, apiKey: string, baseUrl?: string | null): AiProviderPort;
}

export const AI_PROVIDER_FACTORY = Symbol('AI_PROVIDER_FACTORY');

/** Normalized, secret-free error thrown by AiExecutionService and provider adapters. */
export class AiExecutionError extends Error {
  constructor(
    public readonly outcome: AiUsageOutcome,
    public readonly errorCode: string,
    message: string,
  ) {
    super(message);
    this.name = 'AiExecutionError';
  }
}
