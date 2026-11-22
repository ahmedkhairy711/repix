import {
  getChromeStorage,
  getExtensionResourceUrl,
  onRuntimeMessage,
  type ChromeStorageArea,
} from './chrome-api.js';
import { resolveInjectionForHost } from './matcher.js';
import {
  mergeCapturedRequest,
  sanitizeCapturedRequest,
  type RecordedActionCapture,
} from './recorder.js';

const STORAGE_RECORDER_ACTIVE_KEY = 'repixRecorderActive';
const STORAGE_RECORDED_ACTIONS_KEY = 'repixRecordedActions';

let recorderHookInjected = false;
let ignoredOrigins: string[] = [];

function injectRecorderHookIfNeeded(): void {
  if (recorderHookInjected) {
    return;
  }
  const hookUrl = getExtensionResourceUrl('recorder-hook.js');
  if (!hookUrl) {
    return;
  }
  recorderHookInjected = true;
  const script = document.createElement('script');
  script.src = hookUrl;
  script.setAttribute('data-repix-recorder-hook', 'true');
  (document.head ?? document.documentElement).append(script);
}

function setPageRecorderState(active: boolean): void {
  if (active) {
    injectRecorderHookIfNeeded();
  }
  window.postMessage({ source: 'repix-action-recorder-control', active }, window.location.origin);
}

function isRecordedCaptureArray(value: unknown): value is RecordedActionCapture[] {
  return Array.isArray(value);
}

function setupRecorderBridge(localStorageArea: ChromeStorageArea): void {
  let writeChain: Promise<void> = Promise.resolve();

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window || event.origin !== window.location.origin) {
      return;
    }
    const payload: unknown = event.data;
    if (
      typeof payload !== 'object' ||
      payload === null ||
      Reflect.get(payload, 'source') !== 'repix-action-recorder'
    ) {
      return;
    }

    const method = Reflect.get(payload, 'method');
    const url = Reflect.get(payload, 'url');
    const bodyText = Reflect.get(payload, 'bodyText');
    if (typeof method !== 'string' || typeof url !== 'string') {
      return;
    }

    const captured = sanitizeCapturedRequest(
      {
        method,
        url,
        bodyText: typeof bodyText === 'string' ? bodyText : null,
      },
      ignoredOrigins,
    );
    if (!captured) {
      return;
    }

    writeChain = writeChain.then(async () => {
      const current: Record<string, unknown> = await localStorageArea
        .get([STORAGE_RECORDED_ACTIONS_KEY])
        .catch(() => ({}));
      const rawList = current[STORAGE_RECORDED_ACTIONS_KEY];
      const existing: RecordedActionCapture[] = isRecordedCaptureArray(rawList) ? rawList : [];
      const next = mergeCapturedRequest(existing, captured);
      await localStorageArea.set({ [STORAGE_RECORDED_ACTIONS_KEY]: next }).catch(() => undefined);
      return undefined;
    });
  });

  onRuntimeMessage((message: unknown) => {
    if (typeof message !== 'object' || message === null) {
      return;
    }
    const type = Reflect.get(message, 'type');
    if (type === 'REPIX_RECORDER_START') {
      setPageRecorderState(true);
    } else if (type === 'REPIX_RECORDER_STOP') {
      setPageRecorderState(false);
    }
  });

  void localStorageArea
    .get([STORAGE_RECORDER_ACTIVE_KEY])
    .then((state) => {
      if (state[STORAGE_RECORDER_ACTIVE_KEY] === true) {
        setPageRecorderState(true);
      }
      return undefined;
    })
    .catch(() => undefined);
}

async function bootstrapContentScript(): Promise<void> {
  const storage = getChromeStorage();
  if (!storage) {
    return;
  }

  const [managedRaw, syncRaw] = await Promise.all([
    storage.managed?.get(null).catch(() => null) ?? Promise.resolve(null),
    storage.sync?.get(null).catch(() => null) ?? Promise.resolve(null),
  ]);

  const resolved = resolveInjectionForHost(window.location.host, managedRaw, syncRaw);
  if (resolved) {
    ignoredOrigins = [resolved.widgetBaseUrl, resolved.apiBaseUrl];
  }

  if (storage.local) {
    setupRecorderBridge(storage.local);
  }

  if (!resolved) {
    return;
  }
  if (document.querySelector('script[data-repix-extension="true"]')) {
    return;
  }
  if (document.querySelector('[data-repix-copilot-root="true"]')) {
    return;
  }

  const script = document.createElement('script');
  script.src = `${resolved.widgetBaseUrl}/copilot-widget.v1.js`;
  script.defer = true;
  script.setAttribute('data-repix-extension', 'true');
  script.setAttribute('data-repix-key', resolved.binding.publicKey);
  script.setAttribute('data-repix-widget-url', resolved.widgetBaseUrl);
  script.setAttribute('data-repix-api-url', resolved.apiBaseUrl);
  script.setAttribute('data-repix-locale', resolved.binding.locale ?? 'ar');
  script.setAttribute('data-repix-theme', resolved.binding.theme ?? 'auto');
  if (resolved.binding.tokenStorageKey) {
    script.setAttribute('data-repix-token-key', resolved.binding.tokenStorageKey);
  }
  if (resolved.binding.authTokenStorageKey) {
    script.setAttribute('data-repix-auth-token-key', resolved.binding.authTokenStorageKey);
  }

  (document.head ?? document.documentElement).append(script);
}

void bootstrapContentScript();
