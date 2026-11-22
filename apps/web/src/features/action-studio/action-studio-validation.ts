import { ExecutionMode } from '@repix/contracts';

export type RegisterSystemFieldKey = 'name' | 'baseUrl' | 'identityEndpoint' | 'handshakeEndpoint';
export type RegisterSystemErrors = Partial<Record<RegisterSystemFieldKey, string>>;

export interface RegisterSystemDraft {
  name: string;
  baseUrl: string;
  executionMode: ExecutionMode;
  identityEndpoint: string;
  handshakeEndpoint: string;
}

export type CreateActionFieldKey =
  'slug' | 'displayNameAr' | 'displayNameEn' | 'description' | 'pathTemplate';
export type CreateActionErrors = Partial<Record<CreateActionFieldKey, string>>;

export interface CreateActionDraft {
  slug: string;
  displayNameAr: string;
  displayNameEn: string;
  description: string;
  pathTemplate: string;
}

const SLUG_RE = /^[a-z][a-z0-9_]{1,63}$/;

function isAllowedSystemBaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.hostname) {
      return false;
    }
    if (parsed.protocol === 'https:') {
      return true;
    }
    return (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

export function slugifyActionName(input: string): string {
  const clean = input
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '_')
    .replaceAll(/^_+|_+$/g, '')
    .slice(0, 64);
  if (!clean) {
    return '';
  }
  return /^[a-z]/.test(clean) ? clean : `act_${clean}`.slice(0, 64);
}

export function validateRegisterSystemForm(
  draft: RegisterSystemDraft,
  isAr: boolean,
): { ok: boolean; errors: RegisterSystemErrors } {
  const errors: RegisterSystemErrors = {};
  const name = draft.name.trim();
  const baseUrl = draft.baseUrl.trim();

  if (name.length < 2) {
    errors.name = isAr
      ? 'أدخل اسماً واضحاً للنظام (حرفان على الأقل، مثال: CRM المبيعات).'
      : 'Enter a clear system name (at least 2 characters).';
  }

  if (!baseUrl || baseUrl === 'https://' || baseUrl === 'http://') {
    errors.baseUrl = isAr
      ? 'أدخل رابط نظامك (مثال: https://crm.company.com).'
      : 'Enter your system base URL (e.g. https://crm.company.com).';
  } else if (!isAllowedSystemBaseUrl(baseUrl)) {
    errors.baseUrl = isAr
      ? 'يجب أن يكون الرابط صالحاً ويبدأ بـ https:// (أو http://localhost للتطوير).'
      : 'Must be a valid https:// URL (or http://localhost for local dev).';
  }

  if (draft.executionMode === ExecutionMode.UserTokenPassthrough) {
    const endpoint = draft.identityEndpoint.trim();
    if (!endpoint.startsWith('/') || /\s/.test(endpoint)) {
      errors.identityEndpoint = isAr
        ? 'مسار التحقق من الهوية يجب أن يبدأ بـ / وبدون مسافات (مثال: /api/me).'
        : 'Identity endpoint path must start with / and contain no spaces (e.g. /api/me).';
    }
  }

  if (draft.executionMode === ExecutionMode.ServerActAs) {
    const endpoint = draft.handshakeEndpoint.trim();
    if (!endpoint.startsWith('/') || /\s/.test(endpoint)) {
      errors.handshakeEndpoint = isAr
        ? 'مسار اختبار الاتصال يجب أن يبدأ بـ / وبدون مسافات (مثال: /api/repix/handshake).'
        : 'Handshake endpoint path must start with / and contain no spaces.';
    }
  }

  return { ok: Object.keys(errors).length === 0, errors };
}

export function validateCreateActionForm(
  draft: CreateActionDraft,
  isAr: boolean,
): { ok: boolean; errors: CreateActionErrors } {
  const errors: CreateActionErrors = {};
  const slug = draft.slug.trim();
  const nameAr = draft.displayNameAr.trim();
  const nameEn = draft.displayNameEn.trim();
  const desc = draft.description.trim();
  const path = draft.pathTemplate.trim();

  if (!slug) {
    errors.slug = isAr
      ? 'المعرّف البرمجي (Slug) مطلوب (مثال: create_invoice).'
      : 'Action slug is required (e.g. create_invoice).';
  } else if (!SLUG_RE.test(slug)) {
    errors.slug = isAr
      ? 'استخدم حروف إنجليزية صغيرة وأرقام وشرطة سفلية فقط (يبدأ بحرف، مثال: get_orders).'
      : 'Use lowercase snake_case starting with a letter (e.g. get_orders).';
  }

  if (nameAr.length < 2) {
    errors.displayNameAr = isAr
      ? 'أدخل الاسم العربي للأداة (حرفان على الأقل).'
      : 'Enter the Arabic display name (at least 2 characters).';
  }

  if (nameEn.length < 2) {
    errors.displayNameEn = isAr
      ? 'أدخل الاسم الإنجليزي للأداة (حرفان على الأقل).'
      : 'Enter the English display name (at least 2 characters).';
  }

  if (desc.length < 6) {
    errors.description = isAr
      ? 'اكتب وصفاً مختصراً (6 أحرف على الأقل) لمساعدة الـ AI على معرفة متى يستخدم الأداة.'
      : 'Provide a short description (at least 6 chars) so the AI knows when to invoke it.';
  }

  if (!path.startsWith('/') || path === '/' || /\s/.test(path)) {
    errors.pathTemplate = isAr
      ? 'يجب أن يبدأ المسار بـ / بدون مسافات (مثال: /api/orders/{id}).'
      : 'Path must start with / with no spaces (e.g. /api/orders/{id}).';
  }

  return { ok: Object.keys(errors).length === 0, errors };
}
