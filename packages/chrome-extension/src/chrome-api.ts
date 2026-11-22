/** Minimal strict TypeScript interface for Manifest V3 chrome.storage, runtime, and tabs APIs. */
export interface ChromeStorageArea {
  get: (keys?: string[] | null) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
  remove: (keys: string | string[]) => Promise<void>;
  clear: () => Promise<void>;
}

export interface ChromeStorageNamespace {
  managed?: ChromeStorageArea;
  sync?: ChromeStorageArea;
  local?: ChromeStorageArea;
}

export interface ActiveTabInfo {
  id: number;
  url: string;
}

export interface TabMessageResult {
  delivered: boolean;
  response?: unknown;
}

function asStorageArea(value: unknown): ChromeStorageArea | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const getFn: unknown = Reflect.get(value, 'get');
  const setFn: unknown = Reflect.get(value, 'set');
  const removeFn: unknown = Reflect.get(value, 'remove');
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
    remove: (keys: string | string[]) =>
      typeof removeFn === 'function'
        ? Promise.resolve(Reflect.apply(removeFn, value, [keys])).then(() => undefined)
        : Promise.resolve(),
    clear: () =>
      typeof clearFn === 'function'
        ? Promise.resolve(Reflect.apply(clearFn, value, [])).then(() => undefined)
        : Promise.resolve(),
  };
}

function getChromeNamespace(key: string): object | null {
  const globalChrome: unknown = Reflect.get(globalThis, 'chrome');
  if (typeof globalChrome !== 'object' || globalChrome === null) {
    return null;
  }
  const ns: unknown = Reflect.get(globalChrome, key);
  if (typeof ns !== 'object' || ns === null) {
    return null;
  }
  return ns;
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

export function onStorageChanged(
  handler: (changes: Record<string, unknown>, areaName: string) => void,
): void {
  const globalChrome: unknown = Reflect.get(globalThis, 'chrome');
  if (typeof globalChrome !== 'object' || globalChrome === null) {
    return;
  }
  const storage: unknown = Reflect.get(globalChrome, 'storage');
  if (typeof storage !== 'object' || storage === null) {
    return;
  }
  const onChanged: unknown = Reflect.get(storage, 'onChanged');
  if (typeof onChanged !== 'object' || onChanged === null) {
    return;
  }
  const addListenerFn: unknown = Reflect.get(onChanged, 'addListener');
  if (typeof addListenerFn === 'function') {
    Reflect.apply(addListenerFn, onChanged, [
      (changes: unknown, areaName: unknown) => {
        if (
          typeof changes === 'object' &&
          changes !== null &&
          !Array.isArray(changes) &&
          typeof areaName === 'string'
        ) {
          handler(Object.fromEntries(Object.entries(changes)), areaName);
        }
      },
    ]);
  }
}

export function getExtensionResourceUrl(path: string): string | null {
  const runtime = getChromeNamespace('runtime');
  if (!runtime) {
    return null;
  }
  const getUrlFn: unknown = Reflect.get(runtime, 'getURL');
  if (typeof getUrlFn !== 'function') {
    return null;
  }
  const result: unknown = Reflect.apply(getUrlFn, runtime, [path]);
  return typeof result === 'string' ? result : null;
}

export function onRuntimeMessage(
  handler: (message: unknown, sendResponse: (response: unknown) => void) => void,
): void {
  const runtime = getChromeNamespace('runtime');
  if (!runtime) {
    return;
  }
  const onMessage: unknown = Reflect.get(runtime, 'onMessage');
  if (typeof onMessage !== 'object' || onMessage === null) {
    return;
  }
  const addListenerFn: unknown = Reflect.get(onMessage, 'addListener');
  if (typeof addListenerFn === 'function') {
    Reflect.apply(addListenerFn, onMessage, [
      (message: unknown, _sender: unknown, sendResponse: unknown) => {
        const reply = (payload: unknown): void => {
          if (typeof sendResponse === 'function') {
            Reflect.apply(sendResponse, undefined, [payload]);
          }
        };
        handler(message, reply);
      },
    ]);
  }
}

export async function getActiveTabInfo(): Promise<ActiveTabInfo | null> {
  const tabs = getChromeNamespace('tabs');
  if (!tabs) {
    return null;
  }
  const queryFn: unknown = Reflect.get(tabs, 'query');
  if (typeof queryFn !== 'function') {
    return null;
  }
  try {
    const found: unknown = await Promise.resolve(
      Reflect.apply(queryFn, tabs, [{ active: true, currentWindow: true }]),
    );
    if (!Array.isArray(found) || found.length === 0) {
      return null;
    }
    const firstTab: unknown = found[0];
    if (typeof firstTab !== 'object' || firstTab === null) {
      return null;
    }
    const id: unknown = Reflect.get(firstTab, 'id');
    const url: unknown = Reflect.get(firstTab, 'url');
    if (typeof id !== 'number' || typeof url !== 'string') {
      return null;
    }
    return { id, url };
  } catch {
    return null;
  }
}

export async function sendMessageToActiveTab(
  message: Record<string, unknown>,
): Promise<TabMessageResult> {
  const tabs = getChromeNamespace('tabs');
  if (!tabs) {
    return { delivered: false };
  }
  const sendMessageFn: unknown = Reflect.get(tabs, 'sendMessage');
  if (typeof sendMessageFn !== 'function') {
    return { delivered: false };
  }
  const activeTab = await getActiveTabInfo();
  if (!activeTab) {
    return { delivered: false };
  }
  try {
    const response: unknown = await Promise.resolve(
      Reflect.apply(sendMessageFn, tabs, [activeTab.id, message]),
    );
    return { delivered: true, response };
  } catch {
    return { delivered: false };
  }
}

export async function reloadActiveTab(): Promise<boolean> {
  const tabs = getChromeNamespace('tabs');
  if (!tabs) {
    return false;
  }
  const reloadFn: unknown = Reflect.get(tabs, 'reload');
  if (typeof reloadFn !== 'function') {
    return false;
  }
  const activeTab = await getActiveTabInfo();
  if (!activeTab) {
    return false;
  }
  try {
    await Promise.resolve(Reflect.apply(reloadFn, tabs, [activeTab.id]));
    return true;
  } catch {
    return false;
  }
}

export function openNewTab(url: string): void {
  const tabs = getChromeNamespace('tabs');
  if (tabs) {
    const createFn: unknown = Reflect.get(tabs, 'create');
    if (typeof createFn === 'function') {
      Reflect.apply(createFn, tabs, [{ url }]);
      return;
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
