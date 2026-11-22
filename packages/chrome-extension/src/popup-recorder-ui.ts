import {
  getActiveTabInfo,
  onStorageChanged,
  openNewTab,
  reloadActiveTab,
  sendMessageToActiveTab,
  type ChromeStorageArea,
} from './chrome-api.js';
import type { ExtensionPolicyConfig } from './matcher.js';
import { exportRecordedRequestsAsHar, type RecordedActionCapture } from './recorder.js';
import { evaluateRecordingReadiness } from './validation.js';

const STORAGE_RECORDER_ACTIVE_KEY = 'repixRecorderActive';
const STORAGE_RECORDED_ACTIONS_KEY = 'repixRecordedActions';

function getButton(id: string): HTMLButtonElement | null {
  const el = document.getElementById(id);
  return el instanceof HTMLButtonElement ? el : null;
}

function isRecordedCaptureArray(value: unknown): value is RecordedActionCapture[] {
  return Array.isArray(value);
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

export interface RecorderUiController {
  refreshReadiness: () => Promise<void>;
}

export async function initRecorderUi(params: {
  localStorageArea: ChromeStorageArea;
  getEffectiveConfig: () => ExtensionPolicyConfig | null;
  resolveWidgetUrl: () => string;
  onNavigateToSetup: () => void;
}): Promise<RecorderUiController> {
  const { localStorageArea, getEffectiveConfig, resolveWidgetUrl, onNavigateToSetup } = params;
  const toggleBtn = getButton('recorder-toggle-btn');
  const exportBtn = getButton('recorder-export-btn');
  const copyBtn = getButton('recorder-copy-btn');
  const clearBtn = getButton('recorder-clear-btn');
  const gotoSetupBtn = getButton('recorder-goto-setup-btn');
  const reloadTabBtn = getButton('recorder-reload-tab-btn');
  const readinessBox = document.getElementById('recorder-readiness');
  const readinessText = document.getElementById('recorder-readiness-text');
  const listEl = document.getElementById('recorder-list');
  const countEl = document.getElementById('recorder-count');
  const statusEl = document.getElementById('recorder-status');

  let isRecording = false;
  let canRecordNow = false;
  let captures: RecordedActionCapture[] = [];

  const setStatus = (text: string, tone: 'ok' | 'error' | 'muted' = 'ok'): void => {
    if (!statusEl) {
      return;
    }
    statusEl.className = `status ${tone}`;
    statusEl.textContent = text;
  };

  const updateToggleAppearance = (): void => {
    if (!toggleBtn) {
      return;
    }
    toggleBtn.textContent = isRecording
      ? 'إيقاف تسجيل الأفعال (جارٍ الالتقاط…)'
      : 'ابدأ تسجيل أفعال النظام';
    toggleBtn.className = isRecording ? 'danger' : 'primary';
    toggleBtn.disabled = !isRecording && !canRecordNow;
  };

  const refreshReadiness = async (): Promise<void> => {
    const activeTab = await getActiveTabInfo();
    const readiness = evaluateRecordingReadiness({
      activeTabUrl: activeTab?.url ?? null,
      config: getEffectiveConfig(),
    });
    canRecordNow = readiness.canRecord;
    if (readinessBox && readinessText) {
      readinessBox.className = readiness.canRecord ? 'notice ok' : 'notice warn';
      readinessText.textContent = readiness.canRecord
        ? `جاهز للتسجيل على: ${readiness.targetHost}`
        : readiness.message;
    }
    if (gotoSetupBtn) {
      const showSetupCta = !readiness.canRecord && readiness.actionTarget === 'setup';
      gotoSetupBtn.style.display = showSetupCta ? 'inline-block' : 'none';
      if (!readiness.canRecord && readiness.actionLabel) {
        gotoSetupBtn.textContent = readiness.actionLabel;
      }
    }
    if (reloadTabBtn) {
      reloadTabBtn.style.display = 'none';
    }
    updateToggleAppearance();
  };

  const refreshState = async (): Promise<void> => {
    const state: Record<string, unknown> = await localStorageArea
      .get([STORAGE_RECORDER_ACTIVE_KEY, STORAGE_RECORDED_ACTIONS_KEY])
      .catch(() => ({}));
    isRecording = state[STORAGE_RECORDER_ACTIVE_KEY] === true;
    const rawList = state[STORAGE_RECORDED_ACTIONS_KEY];
    captures = isRecordedCaptureArray(rawList) ? rawList : [];
    renderRecordedList(captures, listEl, countEl, exportBtn, copyBtn);
    await refreshReadiness();
  };

  await refreshState();

  onStorageChanged((changes, areaName) => {
    if (areaName !== 'local') {
      return;
    }
    if (STORAGE_RECORDED_ACTIONS_KEY in changes || STORAGE_RECORDER_ACTIVE_KEY in changes) {
      void refreshState();
    }
  });

  gotoSetupBtn?.addEventListener('click', () => {
    onNavigateToSetup();
  });

  reloadTabBtn?.addEventListener('click', () => {
    void reloadActiveTab().then((reloaded) => {
      if (reloaded) {
        setStatus('تم تحديث الصفحة — انتظر ثانية ثم اضغط «ابدأ تسجيل أفعال النظام».', 'muted');
        if (reloadTabBtn) {
          reloadTabBtn.style.display = 'none';
        }
      }
      return undefined;
    });
  });

  toggleBtn?.addEventListener('click', () => {
    void (async () => {
      if (isRecording) {
        isRecording = false;
        updateToggleAppearance();
        await localStorageArea.set({ [STORAGE_RECORDER_ACTIVE_KEY]: false });
        await sendMessageToActiveTab({ type: 'REPIX_RECORDER_STOP' });
        setStatus('تم إيقاف التسجيل. يمكنك الآن تصدير الملف إلى Repix Action Studio.', 'ok');
        return;
      }

      await refreshReadiness();
      if (!canRecordNow) {
        setStatus('أكمل ربط النظام وافتح تبويب الـ CRM أولاً قبل بدء التسجيل.', 'error');
        return;
      }

      const result = await sendMessageToActiveTab({ type: 'REPIX_RECORDER_START' });
      const ackOk =
        result.delivered &&
        typeof result.response === 'object' &&
        result.response !== null &&
        Reflect.get(result.response, 'ok') === true;

      if (!result.delivered) {
        setStatus(
          'الصفحة الحالية كانت مفتوحة قبل تفعيل الإضافة — اضغط «تحديث الصفحة الآن» ثم ابدأ التسجيل.',
          'error',
        );
        if (reloadTabBtn) {
          reloadTabBtn.style.display = 'inline-block';
        }
        return;
      }

      if (!ackOk) {
        setStatus(
          'تعذّر تفعيل المسجّل على هذه الصفحة — تأكد من تطابق الدومين في «ربط النظام» ثم حدّث الصفحة.',
          'error',
        );
        if (reloadTabBtn) {
          reloadTabBtn.style.display = 'inline-block';
        }
        return;
      }

      isRecording = true;
      await localStorageArea.set({ [STORAGE_RECORDER_ACTIVE_KEY]: true });
      updateToggleAppearance();
      setStatus(
        'التسجيل يعمل الآن! تصفّح نظام الـ CRM وافتح العملاء أو الطلبات لمدة 30 ثانية.',
        'ok',
      );
    })();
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
    setStatus(
      'تم تنزيل repix-recorded-actions.har وفتح Action Studio — ارفع الملف هناك للمعاينة.',
      'ok',
    );
  });

  copyBtn?.addEventListener('click', () => {
    if (captures.length === 0) {
      return;
    }
    const harJson = exportRecordedRequestsAsHar(captures);
    void navigator.clipboard
      ?.writeText(harJson)
      .then(() => {
        setStatus(
          'تم نسخ HAR JSON المنقّى (بدون توكنز أو PII) — الصقه في Smart Action Discovery.',
          'ok',
        );
        return undefined;
      })
      .catch(() => undefined);
  });

  clearBtn?.addEventListener('click', () => {
    captures = [];
    void localStorageArea.set({ [STORAGE_RECORDED_ACTIONS_KEY]: [] }).then(() => {
      renderRecordedList(captures, listEl, countEl, exportBtn, copyBtn);
      setStatus('تم مسح الأفعال المسجّلة.', 'muted');
      return undefined;
    });
  });

  return { refreshReadiness };
}
