/**
 * Environment validation. The app refuses to boot with an invalid config
 * (fail fast — constitution §II Security & Privacy by Default).
 *
 * Secrets MUST come from the environment / secret manager, never from Git.
 * See apps/api/.env.example for the full list.
 */

export const NodeEnv = {
  Development: 'development',
  Test: 'test',
  Production: 'production',
} as const;
export type NodeEnv = (typeof NodeEnv)[keyof typeof NodeEnv];

export interface Env {
  NODE_ENV: NodeEnv;
  PORT: number;
  /** Comma-separated list of allowed browser origins. */
  CORS_ORIGINS: string[];
}

function parseNodeEnv(value: unknown): NodeEnv | null {
  const candidate = typeof value === 'string' ? value : NodeEnv.Development;
  switch (candidate) {
    case NodeEnv.Development:
    case NodeEnv.Test:
    case NodeEnv.Production:
      return candidate;
    default:
      return null;
  }
}

export function validateEnv(raw: Record<string, unknown>): Env {
  const errors: string[] = [];

  const nodeEnv = parseNodeEnv(raw.NODE_ENV);
  if (nodeEnv === null) {
    errors.push(`NODE_ENV must be one of: ${Object.values(NodeEnv).join(', ')}`);
  }

  const port = Number(raw.PORT ?? 3000);
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
    errors.push('PORT must be an integer between 1 and 65535');
  }

  const corsRaw = typeof raw.CORS_ORIGINS === 'string' ? raw.CORS_ORIGINS : '';
  const corsOrigins = corsRaw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (errors.length > 0 || nodeEnv === null) {
    throw new Error(`Invalid environment configuration:\n- ${errors.join('\n- ')}`);
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    CORS_ORIGINS: corsOrigins,
  };
}
