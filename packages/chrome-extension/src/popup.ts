import {
  getChromeStorage,
  openNewTab,
  sendMessageToActiveTab,
  type ChromeStorageArea,
} from './chrome-api.js';
import { isAllowedServiceUrl, normalizeDomainPattern, parsePolicyConfig } from './matcher.js';
import { exportRecordedRequestsAsHar, type RecordedActionCapture } from './recorder.js';

const STORAGE_RECORDER_ACTIVE_KEY = 'repixRecorderActive';
const STORAGE_RECORDED_ACTIONS_KEY = 'repixRecordedActions';

function getInput(id: string): HTMLInputElement | null {
  const el = document.getElementById(id);
  return el instanceof HTMLInputElement ? el : null;
}

function getButton(id: string): HTMLButtonElement | null {
  const el = document.getElementById(id);
  return el instanceof HTMLButtonElement ? el : null;
}

function renderRecordedList(
  captures: readonly RecordedActionCapture[],
  listEl: HTMLElement | null,
  countEl: HTMLElement | null,
  exportBtn: HTMLButtonElement | null,
  copyBtn: HTMLButtonElement | null,
): void {
  if (countEl) {
    countEl.textContent = `${String(captures.length)} عملية`;
  }
  if (exportBtn) {
    exportBtn.disabled = captures.length === 0;
  }
  if (copyBtn) {
    copyBtn.disabled = captures.length === 0;
  }
  if (!listEl) {
    return;
  }
  listEl.innerHTML = '';
  for (const item of captures.slice(-8).toReversed()) {
    const li = document.createElement('li');
    const methodBadge = document.createElement('strong');
    methodBadge.className = `method-tag ${item.method}`;
    methodBadge.textContent = item.method;
    const pathSpan = document.createElement('span');
    pathSpan.className = 'path';
    pathSpan.dir = 'ltr';
    pathSpan.textContent = item.pathTemplate;
    li.append(methodBadge, pathSpan);
    listEl.append(li);
  }
}

function initPopupTabs(): void {
  const recorderTab = getButton('tab-recorder');
  const setupTab = getButton('tab-setup');
  const recorderPanel = document.getElementById('panel-recorder');
  const setupPanel = document.getElementById('panel-setup');

  const activate = (target: 'recorder' | 'setup'): void => {
    const isRecorder = target === 'recorder';
    recorderTab?.classList.toggle('active', isRecorder);
    setupTab?.classList.toggle('active', !isRecorder);
    recorderTab?.setAttribute('aria-selected', String(isRecorder));
    setupTab?.setAttribute('aria-selected', String(!isRecorder));
    recorderPanel?.classList.toggle('active', isRecorder);
    setupPanel?.classList.toggle('active', !isRecorder);
  };

  recorderTab?.addEventListener('click', () => activate('recorder'));
  setupTab?.addEventListener('click', () => activate('setup'));
}

function isRecordedCaptureArray(value: unknown): value is RecordedActionCapture[] {
  return Array.isArray(value);
}

async function initRecorderUi(
  localStorageArea: ChromeStorageArea,
  resolveWidgetUrl: () => string,
): Promise<void> {
  const toggleBtn = getButton('recorder-toggle-btn');
  const exportBtn = getButton('recorder-export-btn');
  const copyBtn = getButton('recorder-copy-btn');
  const clearBtn = getButton('recorder-clear-btn');
  const listEl = document.getElementById('recorder-list');
  const countEl = document.getElementById('recorder-count');
  const statusEl = document.getElementById('recorder-status');

  if (!toggleBtn) {
    return;
  }

  let isRecording = false;
  let captures: RecordedActionCapture[] = [];

  const updateToggleAppearance = (): void => {
    toggleBtn.textContent = isRecording
      ? 'إيقاف تسجيل الأفعال (جارٍ الالتقاط…)'
      : 'ابدأ تسجيل أفعال النظام';
    toggleBtn.className = isRecording ? 'danger' : 'primary';
  };

  const refreshState = async (): Promise<void> => {
    const state: Record<string, unknown> = await localStorageArea
      .get([STORAGE_RECORDER_ACTIVE_KEY, STORAGE_RECORDED_ACTIONS_KEY])
      .catch(() => ({}));
    isRecording = state[STORAGE_RECORDER_ACTIVE_KEY] === true;
    const rawList = state[STORAGE_RECORDED_ACTIONS_KEY];
    captures = isRecordedCaptureArray(rawList) ? rawList : [];
    updateToggleAppearance();
    renderRecordedList(captures, listEl, countEl, exportBtn, copyBtn);
  };

  await refreshState();

  toggleBtn.addEventListener('click', () => {
    const nextActive = !isRecording;
    isRecording = nextActive;
    updateToggleAppearance();
    void localStorageArea
      .set({ [STORAGE_RECORDER_ACTIVE_KEY]: nextActive })
      .then(() =>
        sendMessageToActiveTab({
          type: nextActive ? 'REPIX_RECORDER_START' : 'REPIX_RECORDER_STOP',
        }),
      )
      .then(() => {
        if (statusEl) {
          statusEl.textContent = nextActive
            ? 'التسجيل يعمل الآن! تصفّح نظام الـ CRM وافتح العملاء أو الطلبات لمدة 30 ثانية.'
            : 'تم إيقاف التسجيل. يمكنك الآن تصدير الملف إلى Repix Action Studio.';
        }
        return undefined;
      });
  });

  exportBtn?.addEventListener('click', () => {
    if (captures.length === 0) {
      return;
    }
    const harJson = exportRecordedRequestsAsHar(captures);
    const blob = new Blob([harJson], { type: 'application/json' });
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = 'repix-recorded-actions.har';
    link.click();
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 2000);

    const studioBase = resolveWidgetUrl() || 'https://repix-web.vercel.app';
    openNewTab(`${studioBase.replace(/\/+$/, '')}/app/copilot`);
    if (statusEl) {
      statusEl.textContent =
        'تم تنزيل repix-recorded-actions.har وفتح Action Studio — ارفع الملف هناك للمعاينة.';
    }
  });

  copyBtn?.addEventListener('click', () => {
    if (captures.length === 0) {
      return;
    }
    const harJson = exportRecordedRequestsAsHar(captures);
    void navigator.clipboard
      ?.writeText(harJson)
      .then(() => {
        if (statusEl) {
          statusEl.textContent =
            'تم نسخ HAR JSON المنقّى (بدون توكنز أو PII) — الصقه في Smart Action Discovery.';
        }
        return undefined;
      })
      .catch(() => undefined);
  });

  clearBtn?.addEventListener('click', () => {
    captures = [];
    void localStorageArea.set({ [STORAGE_RECORDED_ACTIONS_KEY]: [] }).then(() => {
      renderRecordedList(captures, listEl, countEl, exportBtn, copyBtn);
      if (statusEl) {
        statusEl.textContent = 'تم مسح الأفعال المسجّلة.';
      }
      return undefined;
    });
  });
}

async function initPopup(): Promise<void> {
  initPopupTabs();
  const storage = getChromeStorage();
  const managedBanner = document.getElementById('managed-banner');
  const managedList = document.getElementById('managed-list');
  const syncForm = document.getElementById('sync-form');
  const statusEl = document.getElementById('status');
  const clearBtn = document.getElementById('clear-btn');

  if (!storage || !syncForm) {
    return;
  }

  const managedRaw = (await storage.managed?.get(null).catch(() => null)) ?? null;
  const managedConfig = parsePolicyConfig(managedRaw);
  const syncRaw = (await storage.sync?.get(null).catch(() => null)) ?? null;
  const syncConfig = parsePolicyConfig(syncRaw);

  const widgetInput = getInput('widgetUrl');
  const apiInput = getInput('apiUrl');
  const domainInput = getInput('domain');
  const keyInput = getInput('publicKey');
  const tokenInput = getInput('tokenKey');

  if (storage.local) {
    await initRecorderUi(storage.local, () => {
      const fromInput = widgetInput?.value.trim() ?? '';
      return fromInput || managedConfig?.widgetBaseUrl || syncConfig?.widgetBaseUrl || '';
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
    return;
  }

  if (syncConfig) {
    const first = syncConfig.systems[0];
    if (widgetInput) {
      widgetInput.value = syncConfig.widgetBaseUrl;
    }
    if (apiInput) {
      apiInput.value = syncConfig.apiBaseUrl;
    }
    if (domainInput && first) {
      domainInput.value = first.domain;
    }
    if (keyInput && first) {
      keyInput.value = first.publicKey;
    }
    if (tokenInput && first?.tokenStorageKey) {
      tokenInput.value = first.tokenStorageKey;
    }
  }

  syncForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const widgetBaseUrl = widgetInput?.value.trim() ?? '';
    const apiBaseUrl = apiInput?.value.trim() ?? '';
    const domain = normalizeDomainPattern(domainInput?.value ?? '') ?? '';
    const publicKey = keyInput?.value.trim() ?? '';
    const tokenStorageKey = tokenInput?.value.trim() ?? '';

    if (
      !isAllowedServiceUrl(widgetBaseUrl) ||
      !isAllowedServiceUrl(apiBaseUrl) ||
      !domain ||
      !publicKey
    ) {
      if (statusEl) {
        statusEl.style.color = '#b91c1c';
        statusEl.textContent = 'تأكد من صحة الروابط (HTTPS أو localhost) والدومين والمفتاح العام.';
      }
      return;
    }

    void storage.sync
      ?.set({
        widgetBaseUrl: widgetBaseUrl.replace(/\/+$/, ''),
        apiBaseUrl: apiBaseUrl.replace(/\/+$/, ''),
        systems: [
          {
            domain,
            publicKey,
            locale: 'ar',
            theme: 'auto',
            ...(tokenStorageKey ? { tokenStorageKey } : {}),
          },
        ],
      })
      .then(() => {
        if (statusEl) {
          statusEl.style.color = '#047857';
          statusEl.textContent = 'تم الحفظ! أعد تحميل صفحة الـ CRM لتفعيل المساعد.';
        }
        return undefined;
      });
  });

  clearBtn?.addEventListener('click', () => {
    void storage.sync?.clear().then(() => {
      if (domainInput) {
        domainInput.value = '';
      }
      if (keyInput) {
        keyInput.value = '';
      }
      if (tokenInput) {
        tokenInput.value = '';
      }
      if (statusEl) {
        statusEl.style.color = '#475569';
        statusEl.textContent = 'تم مسح الإعدادات.';
      }
      return undefined;
    });
  });
}

void initPopup();
