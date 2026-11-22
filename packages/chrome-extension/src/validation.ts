import {
  hostnameMatchesPattern,
  isAllowedServiceUrl,
  normalizeDomainPattern,
  type ExtensionPolicyConfig,
} from './matcher.js';

export interface SetupFormValues {
  widgetBaseUrl: string;
  apiBaseUrl: string;
  domain: string;
  publicKey: string;
  tokenStorageKey: string;
}

export type SetupFieldKey = keyof SetupFormValues;
export type SetupValidationErrors = Partial<Record<SetupFieldKey, string>>;

export interface SetupValidationResult {
  ok: boolean;
  errors: SetupValidationErrors;
  normalized?: SetupFormValues;
}

export type RecordingBlockReason = 'no_config' | 'invalid_tab' | 'repix_tab' | 'domain_mismatch';

export type RecordingReadiness =
  | {
      canRecord: true;
      targetHost: string;
    }
  | {
      canRecord: false;
      reason: RecordingBlockReason;
      message: string;
      actionLabel?: string;
      actionTarget?: 'setup';
    };

const PUBLIC_KEY_RE = /^pk_[a-zA-Z0-9_-]{6,128}$/;

function tryParseHttpUrl(rawUrl: string | null | undefined): URL | null {
  if (!rawUrl || !rawUrl.trim()) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:') {
      return parsed;
    }
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function extractHostFromTabUrl(tabUrl: string | null | undefined): string | null {
  const parsed = tryParseHttpUrl(tabUrl);
  if (!parsed) {
    return null;
  }
  return (parsed.port ? parsed.host : parsed.hostname).toLowerCase();
}

export function isRepixDashboardOrigin(
  tabUrl: string | null | undefined,
  widgetBaseUrl: string,
  apiBaseUrl: string,
): boolean {
  const tabParsed = tryParseHttpUrl(tabUrl);
  if (!tabParsed) {
    return false;
  }
  const widgetParsed = tryParseHttpUrl(widgetBaseUrl);
  const apiParsed = tryParseHttpUrl(apiBaseUrl);
  const tabOrigin = tabParsed.origin.toLowerCase();
  return (
    (widgetParsed !== null && widgetParsed.origin.toLowerCase() === tabOrigin) ||
    (apiParsed !== null && apiParsed.origin.toLowerCase() === tabOrigin)
  );
}

export function validateSetupForm(values: SetupFormValues): SetupValidationResult {
  const errors: SetupValidationErrors = {};
  const widgetBaseUrl = values.widgetBaseUrl.trim().replace(/\/+$/, '');
  const apiBaseUrl = values.apiBaseUrl.trim().replace(/\/+$/, '');
  const rawDomain = values.domain.trim();
  const publicKey = values.publicKey.trim();
  const tokenStorageKey = values.tokenStorageKey.trim();

  if (!widgetBaseUrl || !isAllowedServiceUrl(widgetBaseUrl)) {
    errors.widgetBaseUrl = 'أدخل رابط Repix Web صحيح يبدأ بـ https:// أو http://localhost.';
  }

  if (!apiBaseUrl || !isAllowedServiceUrl(apiBaseUrl)) {
    errors.apiBaseUrl = 'أدخل رابط Repix API صحيح يبدأ بـ https:// أو http://localhost.';
  }

  const normalizedDomain = normalizeDomainPattern(rawDomain);
  if (!rawDomain) {
    errors.domain = 'أدخل دومين نظام الـ CRM الخاص بشركتك (مثال: crm.company.com).';
  } else if (!normalizedDomain) {
    errors.domain = 'صيغة الدومين غير صحيحة — اكتب مثال: crm.company.com أو *.company.com.';
  } else {
    const widgetHost = extractHostFromTabUrl(widgetBaseUrl);
    const apiHost = extractHostFromTabUrl(apiBaseUrl);
    if (
      (widgetHost && hostnameMatchesPattern(widgetHost, normalizedDomain)) ||
      (apiHost && hostnameMatchesPattern(apiHost, normalizedDomain))
    ) {
      errors.domain = 'لا تضع رابط لوحة Repix هنا — أدخل دومين نظام الـ CRM الخاص بشركتك.';
    }
  }

  if (!publicKey) {
    errors.publicKey = 'المفتاح العام (Public Key) مطلوب — انسخه من Action Studio في Repix.';
  } else if (/\s/.test(publicKey) || !PUBLIC_KEY_RE.test(publicKey)) {
    errors.publicKey = 'صيغة المفتاح غير صحيحة — يجب أن يبدأ بـ pk_live_ أو pk_stg_ بدون مسافات.';
  }

  if (tokenStorageKey && /\s/.test(tokenStorageKey)) {
    errors.tokenStorageKey = 'اسم مفتاح التوكن يجب ألا يحتوي على مسافات.';
  }

  if (Object.keys(errors).length > 0 || !normalizedDomain) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    errors: {},
    normalized: {
      widgetBaseUrl,
      apiBaseUrl,
      domain: normalizedDomain,
      publicKey,
      tokenStorageKey,
    },
  };
}

export function evaluateRecordingReadiness(params: {
  activeTabUrl: string | null;
  config: ExtensionPolicyConfig | null;
}): RecordingReadiness {
  const { activeTabUrl, config } = params;

  if (!config || config.systems.length === 0) {
    return {
      canRecord: false,
      reason: 'no_config',
      message:
        'اربط نظام الـ CRM أولاً من تبويب «ربط النظام» (الدومين + المفتاح العام) قبل التسجيل.',
      actionLabel: 'اذهب إلى ربط النظام',
      actionTarget: 'setup',
    };
  }

  const activeHost = extractHostFromTabUrl(activeTabUrl);
  if (!activeHost) {
    return {
      canRecord: false,
      reason: 'invalid_tab',
      message:
        'لا يمكن التسجيل داخل صفحات المتصفح الداخلية — افتح تبويب نظام الـ CRM الخاص بشركتك أولاً.',
    };
  }

  if (isRepixDashboardOrigin(activeTabUrl, config.widgetBaseUrl, config.apiBaseUrl)) {
    return {
      canRecord: false,
      reason: 'repix_tab',
      message:
        'أنت حالياً داخل لوحة تحكم Repix — افتح تبويب نظام الـ CRM الخاص بشركتك ثم ابدأ التسجيل منه.',
    };
  }

  const matchesConfigured = config.systems.some((sys) =>
    hostnameMatchesPattern(activeHost, sys.domain),
  );
  if (!matchesConfigured) {
    const domains = config.systems.map((sys) => sys.domain).join('، ');
    return {
      canRecord: false,
      reason: 'domain_mismatch',
      message: `الصفحة الحالية (${activeHost}) غير مطابقة للنظام المربوط (${domains}). افتح صفحة نظامك أو عدّل الدومين.`,
      actionLabel: 'تعديل ربط النظام',
      actionTarget: 'setup',
    };
  }

  return { canRecord: true, targetHost: activeHost };
}
