import type { ApiErrorBody } from '@repix/contracts';

const rawEnvBaseUrl: unknown = import.meta.env.VITE_API_BASE_URL;
const BASE_URL = typeof rawEnvBaseUrl === 'string' ? rawEnvBaseUrl.trim().replace(/\/+$/, '') : '';

export function resolveApiUrl(path: string): string {
  return `${BASE_URL}${path}`;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, string[]> | undefined;
  readonly requestId: string | undefined;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = body.code;
    this.details = body.details;
    this.requestId = body.requestId;
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  return (
    'code' in value &&
    typeof value.code === 'string' &&
    'message' in value &&
    typeof value.message === 'string'
  );
}

async function performFetch(path: string, options: RequestOptions): Promise<Response> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (method !== 'GET') {
    headers['X-Repix-Client'] = 'web';
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    const errorPayload: unknown = contentType.includes('application/json')
      ? await response.json()
      : null;

    if (isErrorBody(errorPayload)) {
      throw new ApiClientError(response.status, errorPayload);
    }
    throw new ApiClientError(response.status, {
      code: 'REQUEST_FAILED',
      message: 'Something went wrong. Please try again.',
    });
  }

  return response;
}

export async function apiRequest<TResponse>(
  path: string,
  options: RequestOptions = {},
): Promise<TResponse> {
  const response = await performFetch(path, options);
  const data: TResponse = await response.json();
  return data;
}

export async function apiRequestVoid(path: string, options: RequestOptions = {}): Promise<void> {
  await performFetch(path, options);
}
