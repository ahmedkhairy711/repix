import { afterEach, describe, expect, it, vi } from 'vitest';
import { autoInitFromScriptTag, init, type RepixCopilotInstance } from './loader.js';

describe('RepixCopilot loader (018-embedded-copilot-widget)', () => {
  let instance: RepixCopilotInstance | null = null;

  afterEach(() => {
    instance?.destroy();
    instance = null;
    document.body.innerHTML = '';
  });

  it('mounts launcher and iframe, toggles via Cmd+K, and rejects untrusted postMessage origins', () => {
    const onActionCompleted = vi.fn<() => void>();
    instance = init({
      publicKey: 'pk_live_test123',
      widgetBaseUrl: 'https://app.repix.ai',
      apiBaseUrl: 'https://api.repix.ai',
      locale: 'ar',
      onActionCompleted,
    });

    const panel = document.querySelector<HTMLElement>('[data-repix-copilot-panel="true"]');
    const launcher = document.querySelector<HTMLButtonElement>(
      '[data-repix-copilot-launcher="true"]',
    );
    expect(panel?.style.display).toBe('none');
    expect(launcher?.innerHTML).toContain('viewBox="0 0 240 208"');

    // Cmd+K opens panel and toggles launcher icon to close
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }));
    expect(panel?.style.display).toBe('block');
    expect(launcher?.getAttribute('aria-expanded')).toBe('true');
    expect(launcher?.innerHTML).toContain('viewBox="0 0 24 24"');

    // Untrusted origin message MUST be ignored
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://evil.example',
        data: {
          type: 'REPIX_ACTION_COMPLETED',
          actionSlug: 'create_invoice',
          executionId: 'exec-1',
          status: 'completed',
        },
      }),
    );
    expect(onActionCompleted).not.toHaveBeenCalled();

    // Trusted origin message MUST be accepted
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://app.repix.ai',
        data: {
          type: 'REPIX_ACTION_COMPLETED',
          actionSlug: 'create_invoice',
          executionId: 'exec-1',
          status: 'completed',
        },
      }),
    );
    expect(onActionCompleted).toHaveBeenCalledTimes(1);
  });

  it('replies to REPIX_READY with REPIX_INIT and replies to REPIX_TOKEN_REQUEST with host token', async () => {
    instance = init({
      publicKey: 'pk_live_demo',
      widgetBaseUrl: 'https://app.repix.ai',
      apiBaseUrl: 'https://api.repix.ai',
      getAuthToken: () => Promise.resolve('host-jwt-abc'),
    });

    const iframe = document.querySelector('iframe');
    expect(iframe).not.toBeNull();
    const postMessageSpy = vi.fn<(msg: unknown, targetOrigin: string) => void>();
    Object.defineProperty(iframe, 'contentWindow', {
      value: { postMessage: postMessageSpy },
      configurable: true,
    });

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://app.repix.ai',
        data: { type: 'REPIX_READY' },
      }),
    );

    expect(postMessageSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'REPIX_INIT',
        publicKey: 'pk_live_demo',
        apiBaseUrl: 'https://api.repix.ai',
      }),
      'https://app.repix.ai',
    );

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://app.repix.ai',
        data: { type: 'REPIX_TOKEN_REQUEST', requestId: 'req-99' },
      }),
    );

    await vi.waitFor(() => {
      expect(postMessageSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'REPIX_TOKEN_RESPONSE',
          requestId: 'req-99',
          token: 'host-jwt-abc',
        }),
        'https://app.repix.ai',
      );
    });
  });

  it('auto-tracks SPA route transitions via History API, infers activeEntity, handles safe REPIX_NAVIGATE, and cleans up on destroy', () => {
    const onNavigate = vi.fn<(path: string) => void>();
    instance = init({
      publicKey: 'pk_live_spa',
      widgetBaseUrl: 'https://app.repix.ai',
      apiBaseUrl: 'https://api.repix.ai',
      onNavigate,
    });

    const iframe = document.querySelector('iframe');
    const postMessageSpy = vi.fn<(msg: unknown, targetOrigin: string) => void>();
    Object.defineProperty(iframe, 'contentWindow', {
      value: { postMessage: postMessageSpy },
      configurable: true,
    });

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://app.repix.ai',
        data: { type: 'REPIX_READY' },
      }),
    );

    window.history.pushState({}, '', '/clients/42');
    expect(postMessageSpy).toHaveBeenCalledWith(
      {
        type: 'REPIX_CONTEXT_UPDATE',
        context: {
          route: '/clients/42',
          activeEntity: { type: 'client', id: '42' },
        },
      },
      'https://app.repix.ai',
    );

    // Safe relative path navigates; protocol-relative external URL is blocked
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://app.repix.ai',
        data: { type: 'REPIX_NAVIGATE', path: '//evil.example/phish' },
      }),
    );
    expect(onNavigate).not.toHaveBeenCalled();

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://app.repix.ai',
        data: { type: 'REPIX_NAVIGATE', path: '/shipments/99' },
      }),
    );
    expect(onNavigate).toHaveBeenCalledWith('/shipments/99');

    instance.destroy();
    instance = null;
    window.history.replaceState({}, '', '/');
  });

  it('auto-initializes declaratively from a 1-line <script data-repix-key> tag and prevents duplicate mounts', () => {
    const script = document.createElement('script');
    script.src = 'https://app.repix.ai/copilot-widget.v1.js';
    script.setAttribute('data-repix-key', 'pk_live_declarative_1');
    script.setAttribute('data-repix-api-url', 'https://api.repix.ai');
    script.setAttribute('data-repix-locale', 'en');
    script.setAttribute('data-repix-token-key', 'auth_token');
    document.head.append(script);

    instance = autoInitFromScriptTag(script);
    expect(instance).not.toBeNull();
    expect(document.querySelectorAll('[data-repix-copilot-root="true"]')).toHaveLength(1);

    // Calling again while mounted is a no-op
    expect(autoInitFromScriptTag(script)).toBeNull();
    script.remove();
  });

  it('auto-detects host dark/light theme changes via MutationObserver and syncs REPIX_THEME_UPDATE / REPIX_THEME_CHANGED', async () => {
    document.documentElement.classList.remove('dark');
    instance = init({
      publicKey: 'pk_live_theme',
      widgetBaseUrl: 'https://app.repix.ai',
      apiBaseUrl: 'https://api.repix.ai',
      theme: 'auto',
    });

    const root = document.querySelector<HTMLElement>('[data-repix-copilot-root="true"]');
    const iframe = document.querySelector('iframe');
    const postMessageSpy = vi.fn<(msg: unknown, targetOrigin: string) => void>();
    Object.defineProperty(iframe, 'contentWindow', {
      value: { postMessage: postMessageSpy },
      configurable: true,
    });

    expect(root?.getAttribute('data-repix-theme')).toBe('light');

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://app.repix.ai',
        data: { type: 'REPIX_READY' },
      }),
    );

    // Host CRM switches to dark mode dynamically
    document.documentElement.classList.add('dark');
    await vi.waitFor(() => {
      expect(root?.getAttribute('data-repix-theme')).toBe('dark');
      expect(postMessageSpy).toHaveBeenCalledWith(
        { type: 'REPIX_THEME_UPDATE', theme: 'dark' },
        'https://app.repix.ai',
      );
    });

    // User manually switches to light mode inside the widget header
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://app.repix.ai',
        data: { type: 'REPIX_THEME_CHANGED', theme: 'light' },
      }),
    );
    expect(root?.getAttribute('data-repix-theme')).toBe('light');
    document.documentElement.classList.remove('dark');
  });

  it('handles REPIX_PAGE_SNAPSHOT_REQUEST and REPIX_FORM_FILL_REQUEST only from trusted origin', () => {
    document.body.innerHTML = `
      <h1>New Shipment</h1>
      <form><input name="receiver_name" type="text" /></form>
    `;
    instance = init({
      publicKey: 'pk_live_dom',
      widgetBaseUrl: 'https://app.repix.ai',
      apiBaseUrl: 'https://api.repix.ai',
    });

    const iframe = document.querySelector('iframe');
    const postMessageSpy = vi.fn<(msg: unknown, targetOrigin: string) => void>();
    Object.defineProperty(iframe, 'contentWindow', {
      value: { postMessage: postMessageSpy },
      configurable: true,
    });

    // Untrusted origin snapshot request ignored
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://evil.example',
        data: { type: 'REPIX_PAGE_SNAPSHOT_REQUEST', requestId: 'snap-evil' },
      }),
    );
    expect(postMessageSpy).not.toHaveBeenCalled();

    // Trusted origin snapshot request succeeds
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://app.repix.ai',
        data: { type: 'REPIX_PAGE_SNAPSHOT_REQUEST', requestId: 'snap-1' },
      }),
    );
    expect(postMessageSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'REPIX_PAGE_SNAPSHOT_RESPONSE',
        requestId: 'snap-1',
        snapshot: expect.objectContaining({
          headings: ['New Shipment'],
        }),
      }),
      'https://app.repix.ai',
    );

    // Trusted origin form fill populates input safely
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://app.repix.ai',
        data: {
          type: 'REPIX_FORM_FILL_REQUEST',
          requestId: 'fill-1',
          fields: [{ fieldKey: 'receiver_name', label: 'Receiver', value: 'Karim Ali' }],
        },
      }),
    );
    expect(document.querySelector<HTMLInputElement>('input[name="receiver_name"]')?.value).toBe(
      'Karim Ali',
    );
    expect(postMessageSpy).toHaveBeenCalledWith(
      {
        type: 'REPIX_FORM_FILL_RESULT',
        requestId: 'fill-1',
        filledCount: 1,
        skippedFields: [],
      },
      'https://app.repix.ai',
    );
  });
});
