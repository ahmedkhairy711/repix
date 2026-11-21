/**
 * Standard API envelopes. Every REST endpoint in @repix/api returns one of
 * these shapes so the web client can handle success/error uniformly.
 */

export interface ApiErrorBody {
  /** Stable, machine-readable code, e.g. `TENANT_ACCESS_DENIED`. */
  code: string;
  /** Human-readable message (safe to display; never contains secrets). */
  message: string;
  /** Optional field-level validation details. */
  details?: Record<string, string[]>;
  /** Correlates the response with server logs. */
  requestId?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  nextCursor: string | null;
}

export interface HealthResponse {
  status: 'ok';
  version: string;
  uptimeSeconds: number;
}

export type DependencyHealthStatus = 'ok' | 'down';

export interface ReadinessResponse {
  status: 'ok' | 'degraded';
  version: string;
  uptimeSeconds: number;
  checks: {
    database: DependencyHealthStatus;
    redis: DependencyHealthStatus;
  };
}
