import type {
  ApprovalRequestDto,
  ConfirmActionExecutionInput,
  CopilotSseEvent,
  StartCopilotRunInput,
  SubmitLocalFetchResultInput,
  WidgetApprovalsAuthInput,
  WidgetDecideApprovalInput,
} from '@repix/contracts';
import { CopilotHttpError } from './copilot-error-format';

export interface WidgetDecideApprovalResponse {
  approval: ApprovalRequestDto;
  executionEvent: CopilotSseEvent | null;
}

const VALID_SSE_EVENTS = new Set<string>([
  'run.started',
  'step.lookup',
  'step.local_fetch',
  'run.clarification',
  'run.action_proposed',
  'run.form_fill_proposed',
  'run.approval_pending',
  'run.message_delta',
  'run.completed',
  'run.error',
]);

function isCopilotSseEvent(candidate: unknown): candidate is CopilotSseEvent {
  if (typeof candidate !== 'object' || candidate === null) {
    return false;
  }
  if (!('event' in candidate) || !('data' in candidate)) {
    return false;
  }
  return (
    typeof candidate.event === 'string' &&
    VALID_SSE_EVENTS.has(candidate.event) &&
    typeof candidate.data === 'object' &&
    candidate.data !== null
  );
}

export function parseSseEventsFromChunk(rawChunk: string): CopilotSseEvent[] {
  const events: CopilotSseEvent[] = [];
  const frames = rawChunk.split(/\r?\n\r?\n/);

  for (const frame of frames) {
    const trimmed = frame.trim();
    if (!trimmed) {
      continue;
    }

    let eventName = '';
    const dataLines: string[] = [];
    for (const line of trimmed.split(/\r?\n/)) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (!eventName || dataLines.length === 0) {
      continue;
    }

    try {
      const parsedData: unknown = JSON.parse(dataLines.join('\n'));
      const candidate: unknown = { event: eventName, data: parsedData };
      if (isCopilotSseEvent(candidate)) {
        events.push(candidate);
      }
    } catch {
      // Ignore malformed SSE frames
    }
  }

  return events;
}

function buildUrl(apiBaseUrl: string, path: string): string {
  const normalizedBase = apiBaseUrl.replace(/\/+$/, '');
  return `${normalizedBase}${path}`;
}

async function postJson<TResponse>(
  apiBaseUrl: string,
  path: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<TResponse> {
  const response = await fetch(buildUrl(apiBaseUrl, path), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    let message = `HTTP ${String(response.status)}`;
    let code: string | undefined;
    try {
      const errBody: unknown = await response.json();
      if (typeof errBody === 'object' && errBody !== null) {
        if ('message' in errBody && typeof errBody.message === 'string') {
          message = errBody.message;
        }
        if ('code' in errBody && typeof errBody.code === 'string') {
          code = errBody.code;
        }
      }
    } catch {
      // Use fallback status message
    }
    throw new CopilotHttpError(response.status, message, code);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType && !contentType.includes('application/json')) {
    throw new CopilotHttpError(502, 'Unexpected non-JSON response from Copilot API');
  }

  const data: TResponse = await response.json();
  return data;
}

export async function streamCopilotRun(
  apiBaseUrl: string,
  input: StartCopilotRunInput,
  onEvent: (event: CopilotSseEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(buildUrl(apiBaseUrl, '/api/v1/copilot/runs/stream'), {
    method: 'POST',
    headers: {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
    signal,
  });

  if (!response.ok) {
    let message = `Copilot stream failed with HTTP ${String(response.status)}`;
    let code: string | undefined;
    try {
      const errBody: unknown = await response.json();
      if (typeof errBody === 'object' && errBody !== null) {
        if ('message' in errBody && typeof errBody.message === 'string') {
          message = errBody.message;
        }
        if ('code' in errBody && typeof errBody.code === 'string') {
          code = errBody.code;
        }
      }
    } catch {
      // Fallback
    }
    throw new CopilotHttpError(response.status, message, code);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('text/html')) {
    throw new CopilotHttpError(502, 'Unexpected HTML response from Copilot stream endpoint');
  }

  if (!response.body) {
    const text = await response.text();
    for (const evt of parseSseEventsFromChunk(text)) {
      onEvent(evt);
    }
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  let done = false;
  while (!done) {
    // Reading sequential stream chunks requires awaiting each chunk in order.
    // oxlint-disable-next-line no-await-in-loop
    const read = await reader.read();
    done = read.done;
    if (read.value) {
      buffer += decoder.decode(read.value, { stream: !done });
      const lastBoundary = buffer.lastIndexOf('\n\n');
      if (lastBoundary !== -1) {
        const complete = buffer.slice(0, lastBoundary + 2);
        buffer = buffer.slice(lastBoundary + 2);
        for (const evt of parseSseEventsFromChunk(complete)) {
          onEvent(evt);
        }
      }
    }
  }

  if (buffer.trim().length > 0) {
    for (const evt of parseSseEventsFromChunk(buffer)) {
      onEvent(evt);
    }
  }
}

export const copilotEmbedApi = {
  confirmExecution(
    apiBaseUrl: string,
    executionId: string,
    input: ConfirmActionExecutionInput,
  ): Promise<CopilotSseEvent> {
    return postJson<CopilotSseEvent>(
      apiBaseUrl,
      `/api/v1/copilot/executions/${encodeURIComponent(executionId)}/confirm`,
      input,
    );
  },

  submitLocalResult(
    apiBaseUrl: string,
    executionId: string,
    input: SubmitLocalFetchResultInput,
  ): Promise<CopilotSseEvent> {
    return postJson<CopilotSseEvent>(
      apiBaseUrl,
      `/api/v1/copilot/executions/${encodeURIComponent(executionId)}/local-result`,
      input,
    );
  },

  listPendingApprovals(
    apiBaseUrl: string,
    input: WidgetApprovalsAuthInput,
    signal?: AbortSignal,
  ): Promise<ApprovalRequestDto[]> {
    return postJson<ApprovalRequestDto[]>(
      apiBaseUrl,
      '/api/v1/copilot/approvals/pending',
      input,
      signal,
    );
  },

  decideApproval(
    apiBaseUrl: string,
    approvalId: string,
    input: WidgetDecideApprovalInput,
  ): Promise<WidgetDecideApprovalResponse> {
    return postJson<WidgetDecideApprovalResponse>(
      apiBaseUrl,
      `/api/v1/copilot/approvals/${encodeURIComponent(approvalId)}/decide`,
      input,
    );
  },
};
