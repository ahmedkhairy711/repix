import type { PoolConfig } from 'pg';

const PEM_BEGIN = '-----BEGIN CERTIFICATE-----';
const PEM_END = '-----END CERTIFICATE-----';

/**
 * Decodes a managed database CA certificate (e.g. Aiven `ca.pem`) supplied via
 * environment variable in any of three common formats:
 * 1. Raw multiline PEM
 * 2. Single-line PEM with literal `\n` escape sequences
 * 3. Base64-encoded PEM
 */
export function decodeDatabaseCaCert(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const unescaped = trimmed.replaceAll('\\n', '\n');
  if (unescaped.includes(PEM_BEGIN) && unescaped.includes(PEM_END)) {
    return unescaped;
  }

  if (/^[A-Za-z0-9+/=\s]+$/.test(trimmed)) {
    const decoded = Buffer.from(trimmed.replaceAll(/\s+/g, ''), 'base64').toString('utf8').trim();
    if (decoded.includes(PEM_BEGIN) && decoded.includes(PEM_END)) {
      return decoded;
    }
  }

  return null;
}

function stripSslModeParam(connectionString: string): string {
  try {
    const parsed = new URL(connectionString);
    parsed.searchParams.delete('sslmode');
    return parsed.toString();
  } catch {
    return connectionString;
  }
}

/**
 * Builds a `pg.Pool` config that enforces verified TLS against a custom CA cert
 * when `DATABASE_CA_CERT` is configured (required for Aiven PostgreSQL).
 * Strips `sslmode` from the URL so `pg-connection-string` does not override our `ssl.ca`.
 */
export function buildPgPoolConfig(connectionString: string, rawCaCert: string): PoolConfig {
  const ca = decodeDatabaseCaCert(rawCaCert);
  if (!ca) {
    return { connectionString };
  }

  return {
    connectionString: stripSslModeParam(connectionString),
    ssl: {
      ca,
      rejectUnauthorized: true,
    },
  };
}
