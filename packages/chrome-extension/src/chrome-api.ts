/** Minimal strict TypeScript interface for Manifest V3 chrome.storage, runtime, and tabs APIs. */
export interface ChromeStorageArea {
  get: (keys?: string[] | null) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
  clear: () => Promise<void>;
}

export interface ChromeStorageNamespace {
  managed?: ChromeStorageArea;
  sync?: ChromeStorageArea;
  local?: ChromeStorageArea;
}

function asStorageArea(value: unknown): ChromeStorageArea | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const getFn: unknown = Reflect.get(value, 'get');
  const setFn: unknown = Reflect.get(value, 'set');
  const clearFn: unknown = Reflect.get(value, 'clear');
  if (typeof getFn !== 'function') {
    return undefined;
  }
  return {
    get: (keys?: string[] | null) =>
      Promise.resolve(Reflect.apply(getFn, value, [keys ?? null])).then((res: unknown) =>
        typeof res === 'object' && res !== null && !Array.isArray(res)
          ? Object.fromEntries(Object.entries(res))
          : {},
      ),
    set: (items: Record<string, unknown>) =>
      typeof setFn === 'function'
        ? Promise.resolve(Reflect.apply(setFn, value, [items])).then(() => undefined)
        : Promise.resolve(),
    clear: () =>
      typeof clearFn === 'function'
        ? Promise.resolve(Reflect.apply(clearFn, value, [])).then(() => undefined)
        : Promise.resolve(),
  };
}

function getChromeGlobal(): Record<string, unknown> | null {
  const globalChrome: unknown = Reflect.get(globalThis, 'chrome');
  if (typeof globalChrome !== 'object' || globalChrome === null) {
    return null;
  }
  return Object.fromEntries(Object.entries(globalChrome));
}

export function getChromeStorage(): ChromeStorageNamespace | null {
  const globalChrome: unknown = Reflect.get(globalThis, 'chrome');
  if (typeof globalChrome !== 'object' || globalChrome === null) {
    return null;
  }
  const storage: unknown = Reflect.get(globalChrome, 'storage');
  if (typeof storage !== 'object' || storage === null) {
    return null;
  }
  const managed = asStorageArea(Reflect.get(storage, 'managed'));
  const sync = asStorageArea(Reflect.get(storage, 'sync'));
  const local = asStorageArea(Reflect.get(storage, 'local'));
  return {
    ...(managed ? { managed } : {}),
    ...(sync ? { sync } : {}),
    ...(local ? { local } : {}),
  };
}

export function getExtensionResourceUrl(path: string): string | null {
  const globalChrome: unknown = Reflect.get(globalThis, 'chrome');
  if (typeof globalChrome !== 'object' || globalChrome === null) {
    return null;
  }
  const runtime: unknown = Reflect.get(globalChrome, 'runtime');
  if (typeof runtime !== 'object' || runtime === null) {
    return null;
  }
  const getUrlFn: unknown = Reflect.get(runtime, 'getURL');
  if (typeof getUrlFn !== 'function') {
    return null;
  }
  const result: unknown = Reflect.apply(getUrlFn, runtime, [path]);
  return typeof result === 'string' ? result : null;
}

export function onRuntimeMessage(handler: (message: unknown) => void): void {
  const globalChrome: unknown = Reflect.get(globalThis, 'chrome');
  if (typeof globalChrome !== 'object' || globalChrome === null) {
    return;
  }
  const runtime: unknown = Reflect.get(globalChrome, 'runtime');
  if (typeof runtime !== 'object' || runtime === null) {
    return;
  }
  const onMessage: unknown = Reflect.get(runtime, 'onMessage');
  if (typeof onMessage !== 'object' || onMessage === null) {
    return;
  }
  const addListenerFn: unknown = Reflect.get(onMessage, 'addListener');
  if (typeof addListenerFn === 'function') {
    Reflect.apply(addListenerFn, onMessage, [
      (message: unknown) => {
        handler(message);
      },
    ]);
  }
}

export async function sendMessageToActiveTab(message: Record<string, unknown>): Promise<void> {
  const globalChrome: unknown = Reflect.get(globalThis, 'chrome');
  if (typeof globalChrome !== 'object' || globalChrome === null) {
    return;
  }
  const tabs: unknown = Reflect.get(globalChrome, 'tabs');
  if (typeof tabs !== 'object' || tabs === null) {
    return;
  }
  const queryFn: unknown = Reflect.get(tabs, 'query');
  const sendMessageFn: unknown = Reflect.get(tabs, 'sendMessage');
  if (typeof queryFn !== 'function' || typeof sendMessageFn !== 'function') {
    return;
  }
  try {
    const found: unknown = await Promise.resolve(
      Reflect.apply(queryFn, tabs, [{ active: true, currentWindow: true }]),
    );
    if (!Array.isArray(found) || found.length === 0) {
      return;
    }
    const firstTab: unknown = found[0];
    if (typeof firstTab !== 'object' || firstTab === null) {
      return;
    }
    const tabId: unknown = Reflect.get(firstTab, 'id');
    if (typeof tabId === 'number') {
      await Promise.resolve(Reflect.apply(sendMessageFn, tabs, [tabId, message])).catch(
        () => undefined,
      );
    }
  } catch {
    // Ignore tabs without content scripts (e.g. chrome://)
  }
}

export function openNewTab(url: string): void {
  const chromeObj = getChromeGlobal();
  const tabs: unknown = chromeObj ? chromeObj.tabs : null;
  if (typeof tabs === 'object' && tabs !== null) {
    const createFn: unknown = Reflect.get(tabs, 'create');
    if (typeof createFn === 'function') {
      Reflect.apply(createFn, tabs, [{ url }]);
      return;
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
