export interface CopilotErrorInput {
  code?: string | null;
  status?: number | null;
  message?: string | null;
}

export class CopilotHttpError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'CopilotHttpError';
    this.status = status;
    this.code = code;
  }
}

const MESSAGES = {
  ar: {
    network:
      'تعذّر الاتصال بخادم المساعد حالياً. تحقق من اتصالك بالإنترنت وحاول مرة أخرى بعد لحظات.',
    auth: 'يلزم تسجيل الدخول في النظام أولاً أو تحديث الصفحة لاستخدام المساعد بصلاحياتك.',
    invalidKey: 'تعذّر التعرف على إعدادات المساعد لهذا النظام. يرجى التواصل مع مسؤول النظام.',
    forbidden:
      'ليس لديك صلاحية لهذا الإجراء، أو أن نطاق الموقع الحالي غير مصرّح له بالاتصال بالمساعد.',
    aiConfig: 'خدمة الذكاء الاصطناعي تحتاج إعداد أو تحديث مفتاح الاتصال من إعدادات مساحة العمل.',
    rateLimit: 'تم إرسال طلبات كثيرة خلال وقت قصير. انتظر لحظات ثم أعد المحاولة.',
    timeout: 'استغرق المساعد وقتاً أطول من المعتاد للرد. يرجى المحاولة مرة أخرى.',
    serviceUnavailable: 'خدمة المساعد غير متاحة مؤقتاً. يرجى المحاولة مرة أخرى بعد قليل.',
    confirmationExpired: 'انتهت صلاحية بطاقة التأكيد. أعد إرسال طلبك للمتابعة.',
    generic: 'حدث خطأ غير متوقع أثناء معالجة طلبك. يرجى المحاولة مرة أخرى.',
  },
  en: {
    network:
      'Could not reach the assistant server right now. Check your internet connection and try again shortly.',
    auth: 'Please sign in to your system or refresh the page so the assistant can verify your session.',
    invalidKey:
      'This assistant integration is inactive or not recognized. Please contact your workspace administrator.',
    forbidden:
      'You do not have permission for this action, or this site domain is not authorized yet.',
    aiConfig:
      'The AI service needs a valid provider API key in workspace AI Settings before it can reply.',
    rateLimit: 'Too many requests in a short time. Please wait a few seconds and try again.',
    timeout: 'The assistant took longer than expected to respond. Please try again.',
    serviceUnavailable: 'The assistant service is temporarily unavailable. Please try again soon.',
    confirmationExpired: 'This confirmation card has expired. Please send your request again.',
    generic: 'Something went wrong while completing your request. Please try again.',
  },
} as const;

function extractErrorFields(error: unknown): CopilotErrorInput {
  if (error instanceof CopilotHttpError) {
    return { status: error.status, code: error.code, message: error.message };
  }
  if (error instanceof Error) {
    return { message: error.message };
  }
  if (typeof error === 'object' && error !== null) {
    const rec = Object.fromEntries(Object.entries(error));
    return {
      code: typeof rec['code'] === 'string' ? rec['code'] : null,
      status: typeof rec['status'] === 'number' ? rec['status'] : null,
      message: typeof rec['message'] === 'string' ? rec['message'] : null,
    };
  }
  if (typeof error === 'string') {
    return { message: error };
  }
  return {};
}

export function formatCopilotUserError(error: unknown, locale: 'ar' | 'en'): string {
  const copy = MESSAGES[locale];
  const { code, status, message } = extractErrorFields(error);
  const upperCode = (code ?? '').toUpperCase();
  const rawMsg = (message ?? '').trim();
  const lowerMsg = rawMsg.toLowerCase();

  if (
    lowerMsg.includes('failed to fetch') ||
    lowerMsg.includes('networkerror') ||
    lowerMsg.includes('load failed') ||
    lowerMsg.includes('network request failed')
  ) {
    return copy.network;
  }

  if (lowerMsg.includes('unknown or inactive copilot public key')) {
    return copy.invalidKey;
  }

  if (
    upperCode === 'AI_AUTH_ERROR' ||
    upperCode === 'AI_PROVIDER_NOT_CONFIGURED' ||
    lowerMsg.includes('ai provider rejected') ||
    lowerMsg.includes('api key not valid') ||
    lowerMsg.includes('no active ai provider')
  ) {
    return copy.aiConfig;
  }

  if (
    upperCode === 'AI_RATE_LIMITED' ||
    status === 429 ||
    lowerMsg.includes('rate limit') ||
    lowerMsg.includes('too many requests')
  ) {
    return copy.rateLimit;
  }

  if (
    upperCode === 'AI_TIMEOUT' ||
    status === 504 ||
    lowerMsg.includes('timed out') ||
    lowerMsg.includes('timeout')
  ) {
    return copy.timeout;
  }

  if (
    lowerMsg.includes('confirmation token') ||
    lowerMsg.includes('already executed') ||
    lowerMsg.includes('expired')
  ) {
    if (lowerMsg.includes('identity token') || lowerMsg.includes('host')) {
      return copy.auth;
    }
    return copy.confirmationExpired;
  }

  if (
    upperCode === 'UNAUTHENTICATED' ||
    status === 401 ||
    lowerMsg.includes('host jwt') ||
    lowerMsg.includes('access token is required') ||
    lowerMsg.includes('rejected user access token')
  ) {
    return copy.auth;
  }

  if (
    upperCode === 'INSUFFICIENT_ROLE' ||
    status === 403 ||
    lowerMsg.includes('origin') ||
    lowerMsg.includes('not authorized')
  ) {
    return copy.forbidden;
  }

  if (
    status === 404 ||
    status === 405 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    lowerMsg.includes('http 404') ||
    lowerMsg.includes('http 405') ||
    lowerMsg.includes('http 50') ||
    lowerMsg.includes('unexpected token')
  ) {
    return copy.serviceUnavailable;
  }

  if (upperCode === 'POLICY_DENIED' && rawMsg.length > 0) {
    return rawMsg;
  }

  return copy.generic;
}
