import { ActionHttpMethod, ActionRiskTier, type RequestFieldMappingDto } from '@repix/contracts';

export class OpenApiImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OpenApiImportError';
  }
}

export interface ParsedOpenApiAction {
  slug: string;
  displayNameAr: string;
  displayNameEn: string;
  description: string;
  httpMethod: ActionHttpMethod;
  pathTemplate: string;
  inputSchemaJson: Record<string, unknown>;
  requestMappingJson: RequestFieldMappingDto[];
  riskTier: ActionRiskTier;
  /** ALWAYS false for imported operations (Secure by Default). */
  isEnabled: false;
}

export const SUPPORTED_IMPORT_METHODS: Record<string, ActionHttpMethod> = {
  get: ActionHttpMethod.Get,
  post: ActionHttpMethod.Post,
  put: ActionHttpMethod.Put,
  patch: ActionHttpMethod.Patch,
  delete: ActionHttpMethod.Delete,
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function toImportSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '_')
    .replaceAll(/^_+|_+$/g, '');
  return cleaned.slice(0, 72) || 'action';
}

export function defaultImportRiskTierFor(method: ActionHttpMethod): ActionRiskTier {
  switch (method) {
    case ActionHttpMethod.Get:
      return ActionRiskTier.Tier0Read;
    case ActionHttpMethod.Delete:
      return ActionRiskTier.Tier2WriteHigh;
    case ActionHttpMethod.Post:
    case ActionHttpMethod.Put:
    case ActionHttpMethod.Patch:
      return ActionRiskTier.Tier1WriteLow;
    default: {
      const exhaustive: never = method;
      throw new Error(`Unsupported HTTP method: ${String(exhaustive)}`);
    }
  }
}
