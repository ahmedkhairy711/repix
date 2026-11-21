import { randomBytes } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import {
  AuthErrorCode,
  ExecutionMode,
  ExternalSystemDto,
  ExternalSystemEnvironment,
  ExternalSystemGeneratedSecretsDto,
  RotateExternalSystemSecretsInput,
} from '@repix/contracts';
import { decryptSecret, encryptSecret } from '../../common/crypto/secret-box.js';
import type { ExternalSystem } from '../../generated/prisma/client.js';
import { SsrfBlockedError, validateTargetUrlStatic } from '../action-executor/ssrf-guard.js';

export function secretContext(tenantId: string, systemId: string): string {
  return `tenant:${tenantId}:external-system:${systemId}`;
}

export function generatePublicKey(env: ExternalSystemEnvironment): string {
  const prefix = env === ExternalSystemEnvironment.Production ? 'pk_live_' : 'pk_stg_';
  return `${prefix}${randomBytes(16).toString('hex')}`;
}

export function generateSecretToken(prefix: string): string {
  return `${prefix}${randomBytes(24).toString('hex')}`;
}

export function toExternalSystemDto(row: ExternalSystem): ExternalSystemDto {
  return {
    id: row.id,
    name: row.name,
    environment: row.environment,
    executionMode: row.executionMode,
    baseUrl: row.baseUrl,
    allowedDomains: row.allowedDomains,
    identityEndpoint: row.identityEndpoint,
    handshakeEndpoint: row.handshakeEndpoint,
    publicKey: row.publicKey,
    hasServiceApiKey: row.encryptedServiceApiKey !== null,
    hasJwtSigningSecret: row.encryptedJwtSigningSecret !== null,
    hasSigningSecret: row.encryptedSigningSecret !== null,
    status: row.status,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function validateSystemBaseUrlAndDomains(
  rawBaseUrl: string,
  providedDomains: string[] | undefined,
  options: { requireHttps: boolean; allowLocalLoopback: boolean },
): { baseUrl: string; allowedDomains: string[] } {
  let parsed: URL;
  try {
    parsed = validateTargetUrlStatic(rawBaseUrl.trim(), options);
  } catch (error: unknown) {
    throw new BadRequestException({
      code: AuthErrorCode.ExternalSystemUrlBlocked,
      message:
        error instanceof SsrfBlockedError ? error.message : 'External system URL is not allowed',
    });
  }

  const host = parsed.hostname.toLowerCase();
  const cleanedDomains = Array.from(
    new Set(
      [host, ...(providedDomains ?? [])]
        .map((d) => d.trim().toLowerCase())
        .filter((d) => d.length > 0),
    ),
  );
  return {
    baseUrl: parsed.origin + parsed.pathname.replace(/\/+$/, ''),
    allowedDomains: cleanedDomains,
  };
}

export function buildCreatedSystemSecrets(
  executionMode: ExecutionMode,
  encryptionKey: Buffer,
  ctx: string,
): {
  generatedSecrets: ExternalSystemGeneratedSecretsDto;
  encryptedSigningSecret: string;
  encryptedServiceApiKey: string | null;
  encryptedJwtSigningSecret: string | null;
} {
  const signingSecret = generateSecretToken('repix_hmac_');
  const generatedSecrets: ExternalSystemGeneratedSecretsDto = { signingSecret };
  let serviceApiKey: string | null = null;
  let jwtSigningSecret: string | null = null;
  if (executionMode === ExecutionMode.ServerActAs) {
    serviceApiKey = generateSecretToken('repix_svc_');
    jwtSigningSecret = generateSecretToken('repix_jwt_');
    generatedSecrets.serviceApiKey = serviceApiKey;
    generatedSecrets.jwtSigningSecret = jwtSigningSecret;
  }
  return {
    generatedSecrets,
    encryptedSigningSecret: encryptSecret(signingSecret, encryptionKey, ctx),
    encryptedServiceApiKey: serviceApiKey ? encryptSecret(serviceApiKey, encryptionKey, ctx) : null,
    encryptedJwtSigningSecret: jwtSigningSecret
      ? encryptSecret(jwtSigningSecret, encryptionKey, ctx)
      : null,
  };
}

export function ensureServerActAsSecrets(
  existing: ExternalSystem,
  nextMode: ExecutionMode,
  encryptionKey: Buffer,
  ctx: string,
): {
  generatedSecrets: ExternalSystemGeneratedSecretsDto;
  encryptedServiceApiKey: string | null;
  encryptedJwtSigningSecret: string | null;
} {
  const generatedSecrets: ExternalSystemGeneratedSecretsDto = {};
  let encryptedServiceApiKey = existing.encryptedServiceApiKey;
  let encryptedJwtSigningSecret = existing.encryptedJwtSigningSecret;

  if (nextMode === ExecutionMode.ServerActAs) {
    if (!encryptedServiceApiKey) {
      const fresh = generateSecretToken('repix_svc_');
      encryptedServiceApiKey = encryptSecret(fresh, encryptionKey, ctx);
      generatedSecrets.serviceApiKey = fresh;
    }
    if (!encryptedJwtSigningSecret) {
      const fresh = generateSecretToken('repix_jwt_');
      encryptedJwtSigningSecret = encryptSecret(fresh, encryptionKey, ctx);
      generatedSecrets.jwtSigningSecret = fresh;
    }
  }
  return { generatedSecrets, encryptedServiceApiKey, encryptedJwtSigningSecret };
}

export function buildRotatedSystemSecrets(
  existing: ExternalSystem,
  input: RotateExternalSystemSecretsInput,
  encryptionKey: Buffer,
  ctx: string,
): {
  generatedSecrets: ExternalSystemGeneratedSecretsDto;
  encryptedServiceApiKey: string | null;
  encryptedJwtSigningSecret: string | null;
  encryptedSigningSecret: string | null;
} {
  const generatedSecrets: ExternalSystemGeneratedSecretsDto = {};
  let encryptedServiceApiKey = existing.encryptedServiceApiKey;
  let encryptedJwtSigningSecret = existing.encryptedJwtSigningSecret;
  let encryptedSigningSecret = existing.encryptedSigningSecret;

  if (input.rotateServiceApiKey) {
    const fresh = generateSecretToken('repix_svc_');
    encryptedServiceApiKey = encryptSecret(fresh, encryptionKey, ctx);
    generatedSecrets.serviceApiKey = fresh;
  }
  if (input.rotateJwtSigningSecret) {
    const fresh = generateSecretToken('repix_jwt_');
    encryptedJwtSigningSecret = encryptSecret(fresh, encryptionKey, ctx);
    generatedSecrets.jwtSigningSecret = fresh;
  }
  if (input.rotateSigningSecret) {
    const fresh = generateSecretToken('repix_hmac_');
    encryptedSigningSecret = encryptSecret(fresh, encryptionKey, ctx);
    generatedSecrets.signingSecret = fresh;
  }
  return {
    generatedSecrets,
    encryptedServiceApiKey,
    encryptedJwtSigningSecret,
    encryptedSigningSecret,
  };
}

export function decryptSystemSecrets(
  row: ExternalSystem,
  encryptionKey: Buffer,
): {
  serviceApiKey: string | null;
  signingSecret: string | null;
  jwtSigningSecret: string | null;
} {
  const ctx = secretContext(row.tenantId, row.id);
  return {
    serviceApiKey: row.encryptedServiceApiKey
      ? decryptSecret(row.encryptedServiceApiKey, encryptionKey, ctx)
      : null,
    signingSecret: row.encryptedSigningSecret
      ? decryptSecret(row.encryptedSigningSecret, encryptionKey, ctx)
      : null,
    jwtSigningSecret: row.encryptedJwtSigningSecret
      ? decryptSecret(row.encryptedJwtSigningSecret, encryptionKey, ctx)
      : null,
  };
}
