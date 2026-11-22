import { describe, expect, it } from 'vitest';
import type { ExtensionPolicyConfig } from './matcher.js';
import {
  hasUnsavedChanges,
  mergeSavedAndDraft,
  parseSetupDraft,
  resolveInitialPopupTab,
} from './popup-draft.js';

const DEFAULTS = {
  widgetBaseUrl: 'https://repix-web.vercel.app',
  apiBaseUrl: 'https://repix-api.onrender.com',
};

const SAVED: ExtensionPolicyConfig = {
  ...DEFAULTS,
  systems: [{ domain: 'crm.acme.com', publicKey: 'pk_live_12345678', locale: 'ar', theme: 'auto' }],
};

describe('popup-draft persistence helpers', () => {
  it('restores unsaved draft fields over defaults when popup reopens after switching tabs', () => {
    const draft = parseSetupDraft({
      domain: 'crm.mycompany.com',
      publicKey: 'pk_live_partial',
    });

    const merged = mergeSavedAndDraft(null, draft, DEFAULTS);
    expect(merged.domain).toBe('crm.mycompany.com');
    expect(merged.publicKey).toBe('pk_live_partial');
    expect(merged.widgetBaseUrl).toBe(DEFAULTS.widgetBaseUrl);
    expect(hasUnsavedChanges(merged, null, DEFAULTS)).toBe(true);
  });

  it('reports no unsaved changes when current values match saved config', () => {
    const merged = mergeSavedAndDraft(SAVED, null, DEFAULTS);
    expect(hasUnsavedChanges(merged, SAVED, DEFAULTS)).toBe(false);
  });

  it('opens setup tab by default when no system is configured yet', () => {
    expect(resolveInitialPopupTab(undefined, false, false)).toBe('setup');
    expect(resolveInitialPopupTab('recorder', false, true)).toBe('setup');
    expect(resolveInitialPopupTab(undefined, true, false)).toBe('recorder');
    expect(resolveInitialPopupTab('setup', true, false)).toBe('setup');
  });
});
