import type { ExtensionPolicyConfig } from './matcher.js';
import type { SetupFormValues } from './validation.js';

export type PopupTabId = 'recorder' | 'setup';

export const STORAGE_SETUP_DRAFT_KEY = 'repixSetupDraft';
export const STORAGE_ACTIVE_TAB_KEY = 'repixPopupActiveTab';

function readStringField(obj: Record<string, unknown>, key: string): string | undefined {
  const val = obj[key];
  return typeof val === 'string' ? val : undefined;
}

export function parseSetupDraft(raw: unknown): Partial<SetupFormValues> | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const obj = Object.fromEntries(Object.entries(raw));
  const draft: Partial<SetupFormValues> = {};
  const widgetBaseUrl = readStringField(obj, 'widgetBaseUrl');
  const apiBaseUrl = readStringField(obj, 'apiBaseUrl');
  const domain = readStringField(obj, 'domain');
  const publicKey = readStringField(obj, 'publicKey');
  const tokenStorageKey = readStringField(obj, 'tokenStorageKey');

  if (widgetBaseUrl !== undefined) {
    draft.widgetBaseUrl = widgetBaseUrl;
  }
  if (apiBaseUrl !== undefined) {
    draft.apiBaseUrl = apiBaseUrl;
  }
  if (domain !== undefined) {
    draft.domain = domain;
  }
  if (publicKey !== undefined) {
    draft.publicKey = publicKey;
  }
  if (tokenStorageKey !== undefined) {
    draft.tokenStorageKey = tokenStorageKey;
  }

  return Object.keys(draft).length > 0 ? draft : null;
}

export function buildBaselineFormValues(
  saved: ExtensionPolicyConfig | null,
  defaults: { widgetBaseUrl: string; apiBaseUrl: string },
): SetupFormValues {
  const first = saved?.systems[0];
  return {
    widgetBaseUrl: saved?.widgetBaseUrl ?? defaults.widgetBaseUrl,
    apiBaseUrl: saved?.apiBaseUrl ?? defaults.apiBaseUrl,
    domain: first?.domain ?? '',
    publicKey: first?.publicKey ?? '',
    tokenStorageKey: first?.tokenStorageKey ?? '',
  };
}

export function mergeSavedAndDraft(
  saved: ExtensionPolicyConfig | null,
  draft: Partial<SetupFormValues> | null,
  defaults: { widgetBaseUrl: string; apiBaseUrl: string },
): SetupFormValues {
  const base = buildBaselineFormValues(saved, defaults);
  if (!draft) {
    return base;
  }
  return {
    widgetBaseUrl: draft.widgetBaseUrl ?? base.widgetBaseUrl,
    apiBaseUrl: draft.apiBaseUrl ?? base.apiBaseUrl,
    domain: draft.domain ?? base.domain,
    publicKey: draft.publicKey ?? base.publicKey,
    tokenStorageKey: draft.tokenStorageKey ?? base.tokenStorageKey,
  };
}

export function hasUnsavedChanges(
  current: SetupFormValues,
  saved: ExtensionPolicyConfig | null,
  defaults: { widgetBaseUrl: string; apiBaseUrl: string },
): boolean {
  const baseline = buildBaselineFormValues(saved, defaults);
  return (
    current.widgetBaseUrl.trim() !== baseline.widgetBaseUrl.trim() ||
    current.apiBaseUrl.trim() !== baseline.apiBaseUrl.trim() ||
    current.domain.trim() !== baseline.domain.trim() ||
    current.publicKey.trim() !== baseline.publicKey.trim() ||
    current.tokenStorageKey.trim() !== baseline.tokenStorageKey.trim()
  );
}

export function resolveInitialPopupTab(
  savedTab: unknown,
  hasConfiguredSystem: boolean,
  hasDraft: boolean,
): PopupTabId {
  if (savedTab === 'setup' || savedTab === 'recorder') {
    if (!hasConfiguredSystem && hasDraft) {
      return 'setup';
    }
    return savedTab;
  }
  return hasConfiguredSystem ? 'recorder' : 'setup';
}
