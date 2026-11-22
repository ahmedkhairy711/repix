/**
 * Lightweight page-world network hook injected ONLY while the admin has Action Recorder enabled.
 * Captures strictly method, URL, and raw JSON string body (sanitized immediately in content script)
 * without touching Authorization headers, cookies, or response payloads.
 */

const REPIX_RECORDER_FLAG = '__repixRecorderInstalled';
const REPIX_RECORDER_ACTIVE = '__repixRecorderActive';

function postCapture(method: string, rawUrl: string, bodyText: string | null): void {
  if (!Reflect.get(window, REPIX_RECORDER_ACTIVE)) {
    return;
  }
  try {
    const resolved = new URL(rawUrl, window.location.href).toString();
    window.postMessage(
      {
        source: 'repix-action-recorder',
        method,
        url: resolved,
        bodyText,
      },
      window.location.origin,
    );
  } catch {
    // Ignore malformed relative URLs
  }
}

function extractBodyText(body: unknown): string | null {
  if (typeof body === 'string') {
    return body.slice(0, 64_000);
  }
  return null;
}

function installPageRecorderHook(): void {
  Reflect.set(window, REPIX_RECORDER_ACTIVE, true);
  if (Reflect.get(window, REPIX_RECORDER_FLAG)) {
    return;
  }
  Reflect.set(window, REPIX_RECORDER_FLAG, true);

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window || event.origin !== window.location.origin) {
      return;
    }
    const data: unknown = event.data;
    if (typeof data !== 'object' || data === null) {
      return;
    }
    if (Reflect.get(data, 'source') === 'repix-action-recorder-control') {
      Reflect.set(window, REPIX_RECORDER_ACTIVE, Reflect.get(data, 'active') === true);
    }
  });

  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    try {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method =
        init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET');
      postCapture(method, url, extractBodyText(init?.body));
    } catch {
      // Never interfere with host CRM requests
    }
    return originalFetch(input, init);
  };

  const xhrProto = XMLHttpRequest.prototype;
  const origOpen: unknown = Reflect.get(xhrProto, 'open');
  const origSend: unknown = Reflect.get(xhrProto, 'send');
  const xhrMeta = new WeakMap<XMLHttpRequest, { method: string; url: string }>();

  xhrProto.open = function openPatched(
    method: string,
    url: string | URL,
    async?: boolean,
    username?: string | null,
    password?: string | null,
  ): void {
    xhrMeta.set(this, { method, url: typeof url === 'string' ? url : url.toString() });
    if (typeof origOpen === 'function') {
      Reflect.apply(origOpen, this, [
        method,
        url,
        async ?? true,
        username ?? null,
        password ?? null,
      ]);
    }
  };

  xhrProto.send = function sendPatched(body?: Document | XMLHttpRequestBodyInit | null): void {
    try {
      const meta = xhrMeta.get(this);
      if (meta) {
        postCapture(meta.method, meta.url, extractBodyText(body));
      }
    } catch {
      // Never interfere with host CRM requests
    }
    if (typeof origSend === 'function') {
      Reflect.apply(origSend, this, [body ?? null]);
    }
  };
}

installPageRecorderHook();
