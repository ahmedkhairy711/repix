import { getChromeStorage } from './chrome-api.js';
import { isAllowedServiceUrl, normalizeDomainPattern, parsePolicyConfig } from './matcher.js';

function getInput(id: string): HTMLInputElement | null {
  const el = document.getElementById(id);
  return el instanceof HTMLInputElement ? el : null;
}

async function initPopup(): Promise<void> {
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

  const syncRaw = (await storage.sync?.get(null).catch(() => null)) ?? null;
  const syncConfig = parsePolicyConfig(syncRaw);
  const widgetInput = getInput('widgetUrl');
  const apiInput = getInput('apiUrl');
  const domainInput = getInput('domain');
  const keyInput = getInput('publicKey');
  const tokenInput = getInput('tokenKey');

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
