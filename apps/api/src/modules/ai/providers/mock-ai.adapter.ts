import {
  AiProviderPort,
  AiRawProviderRequest,
  AiRawProviderResult,
  AiRawStreamChunk,
} from '../ai-provider.port.js';

export type MockAiHandler = (request: AiRawProviderRequest) => Promise<AiRawProviderResult>;

/**
 * Deterministic in-memory `AiProviderPort` for unit, e2e, and CI eval tests.
 * Never makes external network calls.
 */
export class MockAiAdapter implements AiProviderPort {
  readonly calls: AiRawProviderRequest[] = [];
  private readonly queue: Array<AiRawProviderResult | Error> = [];
  private defaultHandler: MockAiHandler | null = null;
  private pingError: Error | null = null;

  enqueueResult(result: AiRawProviderResult): void {
    this.queue.push(result);
  }

  enqueueError(error: Error): void {
    this.queue.push(error);
  }

  setDefaultHandler(handler: MockAiHandler | null): void {
    this.defaultHandler = handler;
  }

  setPingError(error: Error | null): void {
    this.pingError = error;
  }

  reset(): void {
    this.calls.length = 0;
    this.queue.length = 0;
    this.defaultHandler = null;
    this.pingError = null;
  }

  async generate(request: AiRawProviderRequest): Promise<AiRawProviderResult> {
    this.calls.push(request);
    const queued = this.queue.shift();
    if (queued instanceof Error) {
      throw queued;
    }
    if (queued !== undefined) {
      return queued;
    }
    if (this.defaultHandler) {
      return this.defaultHandler(request);
    }
    return {
      text: 'ok',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 20,
      completionTokens: 10,
      totalTokens: 30,
    };
  }

  async *stream(request: AiRawProviderRequest): AsyncIterable<AiRawStreamChunk> {
    const result = await this.generate(request);
    if (result.text.length > 0) {
      const midpoint = Math.max(1, Math.floor(result.text.length / 2));
      yield { type: 'text_delta', delta: result.text.slice(0, midpoint) };
      if (midpoint < result.text.length) {
        yield { type: 'text_delta', delta: result.text.slice(midpoint) };
      }
    }
    for (const toolCall of result.toolCalls) {
      yield { type: 'tool_call', toolCall };
    }
    yield { type: 'completed', result };
  }

  ping(model: string, timeoutMs: number): Promise<void> {
    this.calls.push({
      model,
      messages: [{ role: 'user', content: 'ping' }],
      maxOutputTokens: 1,
      timeoutMs,
    });
    if (this.pingError) {
      return Promise.reject(this.pingError);
    }
    return Promise.resolve();
  }
}
