import { getActiveTabInfo, getChromeStorage, type ChromeStorageArea } from './chrome-api.js';
import { parsePolicyConfig, type ExtensionPolicyConfig } from './matcher.js';
import {
  buildBaselineFormValues,
  hasUnsavedChanges,
  mergeSavedAndDraft,
  parseSetupDraft,
  resolveInitialPopupTab,
  STORAGE_ACTIVE_TAB_KEY,
  STORAGE_SETUP_DRAFT_KEY,
  type PopupTabId,
} from './popup-draft.js';
import { initRecorderUi, type RecorderUiController } from './popup-recorder-ui.js';
import {
  extractHostFromTabUrl,
  isRepixDashboardOrigin,
  validateSetupForm,
  type SetupFieldKey,
  type SetupFormValues,
  type SetupValidationErrors,
} from './validation.js';

const DEFAULT_URLS = {
  widgetBaseUrl: 'https://repix-web.vercel.app',
  apiBaseUrl: 'https://repix-api.onrender.com',
};

const FIELD_INPUT_IDS: Record<SetupFieldKey, string> = {
  widgetBaseUrl: 'widgetUrl',
  apiBaseUrl: 'apiUrl',
  domain: 'domain',
  publicKey: 'publicKey',
  tokenStorageKey: 'tokenKey',
};

const FIELD_ERROR_IDS: Record<SetupFieldKey, string> = {
  widgetBaseUrl: 'err-widgetUrl',
  apiBaseUrl: 'err-apiUrl',
  domain: 'err-domain',
  publicKey: 'err-publicKey',
  tokenStorageKey: 'err-tokenKey',
};

function getInput(id: string): HTMLInputElement | null {
  const el = document.getElementById(id);
  return el instanceof HTMLInputElement ? el : null;
}

function getButton(id: string): HTMLButtonElement | null {
  const el = document.getElementById(id);
  return el instanceof HTMLButtonElement ? el : null;
}

function readFormValues(): SetupFormValues {
  return {
    widgetBaseUrl: getInput('widgetUrl')?.value ?? '',
    apiBaseUrl: getInput('apiUrl')?.value ?? '',
    domain: getInput('domain')?.value ?? '',
    publicKey: getInput('publicKey')?.value ?? '',
    tokenStorageKey: getInput('tokenKey')?.value ?? '',
  };
}

function writeFormValues(values: SetupFormValues): void {
  const entries: Array<[SetupFieldKey, string]> = [
    ['widgetBaseUrl', values.widgetBaseUrl],
    ['apiBaseUrl', values.apiBaseUrl],
    ['domain', values.domain],
    ['publicKey', values.publicKey],
    ['tokenStorageKey', values.tokenStorageKey],
  ];
  for (const [key, val] of entries) {
    const input = getInput(FIELD_INPUT_IDS[key]);
    if (input) {
      input.value = val;
    }
  }
}

function renderFieldErrors(errors: SetupValidationErrors): void {
  const keys: SetupFieldKey[] = [
    'widgetBaseUrl',
    'apiBaseUrl',
    'domain',
    'publicKey',
    'tokenStorageKey',
  ];
  for (const key of keys) {
    const input = getInput(FIELD_INPUT_IDS[key]);
    const errEl = document.getElementById(FIELD_ERROR_IDS[key]);
    const message = errors[key] ?? '';
    input?.classList.toggle('invalid', message.length > 0);
    if (errEl) {
      errEl.textContent = message;
    }
  }
}

function createTabController(localStorageArea: ChromeStorageArea | undefined) {
  const recorderTab = getButton('tab-recorder');
  const setupTab = getButton('tab-setup');
  const recorderPanel = document.getElementById('panel-recorder');
  const setupPanel = document.getElementById('panel-setup');

  const activate = (target: PopupTabId, persist = true): void => {
    const isRecorder = target === 'recorder';
    recorderTab?.classList.toggle('active', isRecorder);
    setupTab?.classList.toggle('active', !isRecorder);
    recorderTab?.setAttribute('aria-selected', String(isRecorder));
    setupTab?.setAttribute('aria-selected', String(!isRecorder));
    recorderPanel?.classList.toggle('active', isRecorder);
    setupPanel?.classList.toggle('active', !isRecorder);
    if (persist) {
      void localStorageArea?.set({ [STORAGE_ACTIVE_TAB_KEY]: target }).catch(() => undefined);
    }
  };

  recorderTab?.addEventListener('click', () => activate('recorder', true));
  setupTab?.addEventListener('click', () => activate('setup', true));

  return { activate };
}

function updateSetupBanners(
  savedConfig: ExtensionPolicyConfig | null,
  currentValues: SetupFormValues,
): void {
  const connectedBanner = document.getElementById('connected-banner');
  const draftBanner = document.getElementById('draft-banner');
  const savedDomain = savedConfig?.systems[0]?.domain;

  if (connectedBanner) {
    if (savedDomain) {
      connectedBanner.style.display = 'block';
      connectedBanner.textContent = `✓ النظام مربوط حالياً على: ${savedDomain}`;
    } else {
      connectedBanner.style.display = 'none';
    }
  }
  if (draftBanner) {
    const unsaved = hasUnsavedChanges(currentValues, savedConfig, DEFAULT_URLS);
    draftBanner.style.display = unsaved ? 'block' : 'none';
  }
}

async function initPopup(): Promise<void> {
  const storage = getChromeStorage();
  const managedBanner = document.getElementById('managed-banner');
  const managedList = document.getElementById('managed-list');
  const syncForm = document.getElementById('sync-form');
  const statusEl = document.getElementById('status');
  const clearBtn = getButton('clear-btn');
  const useCurrentDomainBtn = getButton('use-current-domain-btn');
  const tabs = createTabController(storage?.local);

  if (!storage || !syncForm) {
    return;
  }

  const [managedRaw, syncRaw, localRaw] = await Promise.all([
    storage.managed?.get(null).catch(() => null) ?? Promise.resolve(null),
    storage.sync?.get(null).catch(() => null) ?? Promise.resolve(null),
    storage.local
      ?.get([STORAGE_SETUP_DRAFT_KEY, STORAGE_ACTIVE_TAB_KEY])
      .catch((): Record<string, unknown> => ({})) ?? Promise.resolve<Record<string, unknown>>({}),
  ]);

  const managedConfig = parsePolicyConfig(managedRaw);
  let syncConfig = parsePolicyConfig(syncRaw);
  const savedDraft = parseSetupDraft(localRaw[STORAGE_SETUP_DRAFT_KEY]);
  const getEffectiveConfig = (): ExtensionPolicyConfig | null => managedConfig ?? syncConfig;

  const setSetupStatus = (text: string, tone: 'ok' | 'error' | 'muted'): void => {
    if (!statusEl) {
      return;
    }
    statusEl.className = `status ${tone}`;
    statusEl.textContent = text;
  };

  let recorderController: RecorderUiController | null = null;
  if (storage.local) {
    recorderController = await initRecorderUi({
      localStorageArea: storage.local,
      getEffectiveConfig,
      resolveWidgetUrl: () => {
        const fromInput = getInput('widgetUrl')?.value.trim() ?? '';
        return fromInput || getEffectiveConfig()?.widgetBaseUrl || DEFAULT_URLS.widgetBaseUrl;
      },
      onNavigateToSetup: () => tabs.activate('setup', true),
    });
  }

  if (managedConfig && managedBanner && managedList) {
    managedBanner.style.display = 'block';
    syncForm.style.display = 'none';
    managedList.innerHTML = '';
    for (const sys of managedConfig.systems) {
      const li = document.createElement('li');
      const domainSpan = document.createElement('strong');
      domainSpan.textContent = sys.domain;
      const keySpan = document.createElement('span');
      keySpan.textContent = `${sys.publicKey.slice(0, 12)}…`;
      li.append(domainSpan, keySpan);
      managedList.append(li);
    }
    tabs.activate(resolveInitialPopupTab(localRaw[STORAGE_ACTIVE_TAB_KEY], true, false), false);
    return;
  }

  const initialValues = mergeSavedAndDraft(syncConfig, savedDraft, DEFAULT_URLS);
  writeFormValues(initialValues);
  updateSetupBanners(syncConfig, initialValues);

  const initialTab = resolveInitialPopupTab(
    localRaw[STORAGE_ACTIVE_TAB_KEY],
    syncConfig !== null,
    hasUnsavedChanges(initialValues, syncConfig, DEFAULT_URLS),
  );
  tabs.activate(initialTab, false);

  const persistDraftNow = (): void => {
    const current = readFormValues();
    updateSetupBanners(syncConfig, current);
    void storage.local?.set({ [STORAGE_SETUP_DRAFT_KEY]: current }).catch(() => undefined);
  };

  for (const id of Object.values(FIELD_INPUT_IDS)) {
    getInput(id)?.addEventListener('input', () => {
      renderFieldErrors({});
      persistDraftNow();
    });
  }

  useCurrentDomainBtn?.addEventListener('click', () => {
    void getActiveTabInfo().then((tab) => {
      const current = readFormValues();
      const host = extractHostFromTabUrl(tab?.url);
      if (!host) {
        setSetupStatus('افتح تبويب نظام الـ CRM أولاً (ليس صفحة chrome://).', 'error');
        return undefined;
      }
      if (isRepixDashboardOrigin(tab?.url, current.widgetBaseUrl, current.apiBaseUrl)) {
        setSetupStatus(
          'أنت حالياً على لوحة Repix — افتح تبويب الـ CRM الخاص بشركتك لالتقاط دومينه.',
          'error',
        );
        return undefined;
      }
      const domainInput = getInput('domain');
      if (domainInput) {
        domainInput.value = host;
      }
      renderFieldErrors({});
      persistDraftNow();
      setSetupStatus(
        `تم التقاط الدومين (${host}) وحفظه كمسودة — أدخل المفتاح العام واضغط حفظ.`,
        'ok',
      );
      return undefined;
    });
  });

  syncForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const result = validateSetupForm(readFormValues());
    renderFieldErrors(result.errors);
    if (!result.ok || !result.normalized) {
      setSetupStatus('يرجى تصحيح الحقول المحدّدة بالأحمر أولاً.', 'error');
      return;
    }

    const { widgetBaseUrl, apiBaseUrl, domain, publicKey, tokenStorageKey } = result.normalized;
    const nextConfig: ExtensionPolicyConfig = {
      widgetBaseUrl,
      apiBaseUrl,
      systems: [
        {
          domain,
          publicKey,
          locale: 'ar',
          theme: 'auto',
          ...(tokenStorageKey ? { tokenStorageKey } : {}),
        },
      ],
    };

    void storage.sync
      ?.set({
        widgetBaseUrl: nextConfig.widgetBaseUrl,
        apiBaseUrl: nextConfig.apiBaseUrl,
        systems: nextConfig.systems,
      })
      .then(async () => {
        syncConfig = nextConfig;
        await storage.local?.remove(STORAGE_SETUP_DRAFT_KEY).catch(() => undefined);
        writeFormValues(buildBaselineFormValues(syncConfig, DEFAULT_URLS));
        updateSetupBanners(syncConfig, readFormValues());
        await recorderController?.refreshReadiness();
        setSetupStatus(
          'تم الحفظ بنجاح! أعد تحميل صفحة الـ CRM لتفعيل المساعد ومسجّل الأفعال.',
          'ok',
        );
        return undefined;
      });
  });

  clearBtn?.addEventListener('click', () => {
    void Promise.all([
      storage.sync?.clear().catch(() => undefined),
      storage.local?.remove(STORAGE_SETUP_DRAFT_KEY).catch(() => undefined),
    ]).then(async () => {
      syncConfig = null;
      const defaults = buildBaselineFormValues(null, DEFAULT_URLS);
      writeFormValues(defaults);
      renderFieldErrors({});
      updateSetupBanners(null, defaults);
      await recorderController?.refreshReadiness();
      setSetupStatus('تم مسح الإعدادات والمسودة.', 'muted');
      return undefined;
    });
  });
}

void initPopup();
