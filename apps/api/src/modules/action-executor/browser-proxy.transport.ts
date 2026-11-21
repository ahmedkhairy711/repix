import { createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  ActionExecutionCommand,
  applyServerBoundParams,
  buildRequestParts,
  LocalFetchInstruction,
  TransportExecutionResult,
} from './execution-transport.port.js';

const DEFAULT_INSTRUCTION_TTL_MS = 2 * 60 * 1000;

export function signLocalFetchInstruction(
  instruction: Omit<LocalFetchInstruction, 'instructionSignature'>,
  signingSecret: string,
): string {
  const canonical = JSON.stringify({
    executionId: instruction.executionId,
    idempotencyKey: instruction.idempotencyKey,
    method: instruction.method,
    path: instruction.path,
    query: instruction.query,
    body: instruction.body,
    outputAllowlist: instruction.outputAllowlist,
    expiresAt: instruction.expiresAt,
  });
  return `v1=${createHmac('sha256', signingSecret).update(canonical, 'utf8').digest('hex')}`;
}

export function verifyLocalFetchInstruction(
  instruction: LocalFetchInstruction,
  signingSecret: string,
): boolean {
  const expected = signLocalFetchInstruction(
    {
      executionId: instruction.executionId,
      idempotencyKey: instruction.idempotencyKey,
      method: instruction.method,
      path: instruction.path,
      query: instruction.query,
      headers: instruction.headers,
      body: instruction.body,
      responseRootPath: instruction.responseRootPath,
      outputAllowlist: instruction.outputAllowlist,
      expiresAt: instruction.expiresAt,
    },
    signingSecret,
  );
  const actualBuf = Buffer.from(instruction.instructionSignature, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Level 1 (`browser_proxy`) transport: builds a cryptographically signed,
 * path-allowlisted local fetch instruction executed by the host loader script
 * in the employee's browser using their existing same-origin session cookie.
 */
@Injectable()
export class BrowserProxyTransport {
  prepareLocalInstruction(
    command: ActionExecutionCommand,
    signingSecret: string,
    ttlMs = DEFAULT_INSTRUCTION_TTL_MS,
  ): TransportExecutionResult {
    const effectiveParams = applyServerBoundParams(
      command.params,
      command.action.serverBoundParams,
      command.actor,
    );
    const parts = buildRequestParts(
      command.action.httpMethod,
      command.action.pathTemplate,
      effectiveParams,
      command.action.requestMapping,
      command.action.serverBoundParams,
    );

    const unsigned: Omit<LocalFetchInstruction, 'instructionSignature'> = {
      executionId: command.executionId,
      idempotencyKey: command.idempotencyKey,
      method: command.action.httpMethod,
      path: parts.resolvedPath,
      query: parts.query,
      headers: {
        ...parts.headers,
        'X-Repix-Idempotency-Key': command.idempotencyKey,
      },
      body: parts.body,
      responseRootPath: command.action.responseRootPath,
      outputAllowlist: [...command.action.outputAllowlist],
      expiresAt: new Date(Date.now() + ttlMs).toISOString(),
    };

    const instruction: LocalFetchInstruction = {
      ...unsigned,
      instructionSignature: signLocalFetchInstruction(unsigned, signingSecret),
    };

    return { kind: 'local_fetch_required', instruction };
  }
}
