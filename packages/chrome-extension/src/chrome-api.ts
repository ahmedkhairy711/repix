/** Minimal strict TypeScript interface for Manifest V3 chrome.storage (managed + sync). */
export interface ChromeStorageArea {
  get: (keys?: string[] | null) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
  clear: () => Promise<void>;
}

export interface ChromeStorageNamespace {
  managed?: ChromeStorageArea;
  sync?: ChromeStorageArea;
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
  return {
    ...(managed ? { managed } : {}),
    ...(sync ? { sync } : {}),
  };
}
