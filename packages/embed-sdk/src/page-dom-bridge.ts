import type {
  CopilotFormFillItemDto,
  CopilotPageContextDto,
  CopilotPageFieldDto,
  CopilotPageSnapshotDto,
} from '@repix/contracts';

const MAX_HEADINGS = 15;
const MAX_TEXT_EXCERPT_CHARS = 3000;
const MAX_FORM_FIELDS = 40;
const MAX_SELECT_OPTIONS = 25;
const MAX_FIELD_VALUE_CHARS = 240;

const BLOCKED_INPUT_TYPES = new Set([
  'password',
  'hidden',
  'file',
  'submit',
  'button',
  'reset',
  'image',
]);

const SENSITIVE_FIELD_RE =
  /(pass(word|wd)?|secret|token|otp|pin|cvv|cvc|card[-_ ]?(num|no|number)|credit[-_ ]?card|ssn|national[-_ ]?id|api[-_ ]?key|auth|كلمة\s*(السر|المرور)|الرقم\s*السري|رمز\s*التحقق|البطاقة)/i;

type FillableControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export function inferPageContextFromPath(pathname: string): CopilotPageContextDto {
  const clean = pathname.split('?')[0] ?? '/';
  const segments = clean.split('/').filter(Boolean);
  if (segments.length >= 2) {
    const resource = segments[segments.length - 2];
    const maybeId = segments[segments.length - 1];
    if (resource && maybeId && /^(\d+|[a-f0-9-]{8,}|[A-Z]{2,5}-\d+)$/i.test(maybeId)) {
      return {
        route: clean,
        activeEntity: { type: resource.replace(/s$/i, ''), id: maybeId },
      };
    }
  }
  return { route: clean };
}

function isInsideRepixWidget(el: Element): boolean {
  return Boolean(el.closest('[data-repix-copilot-root="true"]'));
}

function isElementVisible(el: HTMLElement): boolean {
  if (el.hidden || el.getAttribute('aria-hidden') === 'true') {
    return false;
  }
  if (el.style.display === 'none' || el.style.visibility === 'hidden') {
    return false;
  }
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') {
      return false;
    }
  }
  return true;
}

function resolveFieldLabel(el: FillableControl, doc: Document): string {
  const ariaLabel = el.getAttribute('aria-label')?.trim();
  if (ariaLabel) {
    return ariaLabel.slice(0, 120);
  }
  if (el.id) {
    const escapedId = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(el.id) : el.id;
    const explicit = doc.querySelector(`label[for="${escapedId}"]`);
    const labelText = explicit?.textContent?.replace(/\s+/g, ' ').trim();
    if (labelText) {
      return labelText.slice(0, 120);
    }
  }
  const wrappingLabel = el.closest('label');
  if (wrappingLabel) {
    const clone = wrappingLabel.cloneNode(true);
    if (clone instanceof HTMLElement) {
      for (const child of clone.querySelectorAll('input, textarea, select')) {
        child.remove();
      }
      const wrappedText = clone.textContent?.replace(/\s+/g, ' ').trim();
      if (wrappedText) {
        return wrappedText.slice(0, 120);
      }
    }
  }
  const placeholder = 'placeholder' in el ? el.placeholder.trim() : '';
  if (placeholder) {
    return placeholder.slice(0, 120);
  }
  return (el.name || el.id || el.tagName.toLowerCase()).slice(0, 120);
}

export function isSensitiveField(el: FillableControl, resolvedLabel = ''): boolean {
  if (el instanceof HTMLInputElement) {
    const inputType = (el.getAttribute('type') ?? 'text').toLowerCase();
    if (BLOCKED_INPUT_TYPES.has(inputType)) {
      return true;
    }
  }
  const autocomplete = (el.getAttribute('autocomplete') ?? '').toLowerCase();
  if (
    autocomplete.includes('password') ||
    autocomplete.includes('cc-') ||
    autocomplete.includes('one-time-code')
  ) {
    return true;
  }
  const combined = [
    el.name,
    el.id,
    el.getAttribute('aria-label') ?? '',
    'placeholder' in el ? el.placeholder : '',
    resolvedLabel,
  ]
    .filter(Boolean)
    .join(' ');
  return SENSITIVE_FIELD_RE.test(combined);
}

function isFillableElement(el: Element): el is FillableControl {
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  );
}

function collectEligibleControls(
  doc: Document,
): Array<{ fieldKey: string; label: string; element: FillableControl }> {
  const results: Array<{ fieldKey: string; label: string; element: FillableControl }> = [];
  const usedKeys = new Set<string>();
  const rawNodes = doc.querySelectorAll('input, textarea, select');

  for (const node of rawNodes) {
    if (results.length >= MAX_FORM_FIELDS) {
      break;
    }
    if (!isFillableElement(node) || isInsideRepixWidget(node)) {
      continue;
    }
    if (node.disabled || ('readOnly' in node && node.readOnly) || !isElementVisible(node)) {
      continue;
    }
    const label = resolveFieldLabel(node, doc);
    if (isSensitiveField(node, label)) {
      continue;
    }

    const rawBase = (node.name || node.id || `field_${String(results.length)}`)
      .trim()
      .replace(/[^a-zA-Z0-9_.-]+/g, '_')
      .slice(0, 60);
    let fieldKey = rawBase || `field_${String(results.length)}`;
    let suffix = 2;
    while (usedKeys.has(fieldKey)) {
      fieldKey = `${rawBase}_${String(suffix)}`;
      suffix += 1;
    }
    usedKeys.add(fieldKey);
    results.push({ fieldKey, label, element: node });
  }
  return results;
}

function extractVisibleTextExcerpt(doc: Document): string {
  const body = doc.body;
  if (!body) {
    return '';
  }
  const clone = body.cloneNode(true);
  if (!(clone instanceof HTMLElement)) {
    return '';
  }
  const stripSelector =
    'script, style, noscript, svg, template, [data-repix-copilot-root="true"], input[type="password"], input[type="hidden"]';
  for (const el of clone.querySelectorAll(stripSelector)) {
    el.remove();
  }
  const normalized = (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
  return normalized.slice(0, MAX_TEXT_EXCERPT_CHARS);
}

export function captureSanitizedPageSnapshot(doc: Document): CopilotPageSnapshotDto {
  const headings: string[] = [];
  for (const h of doc.querySelectorAll('h1, h2, h3')) {
    if (headings.length >= MAX_HEADINGS) {
      break;
    }
    if (isInsideRepixWidget(h) || !(h instanceof HTMLElement) || !isElementVisible(h)) {
      continue;
    }
    const text = (h.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text.length > 0) {
      headings.push(text.slice(0, 160));
    }
  }

  const controls = collectEligibleControls(doc);
  const fields: CopilotPageFieldDto[] = controls.map(({ fieldKey, label, element }) => {
    const tag = element.tagName.toLowerCase();
    const typedTag: 'input' | 'textarea' | 'select' =
      tag === 'textarea' ? 'textarea' : tag === 'select' ? 'select' : 'input';
    const currentValue =
      element instanceof HTMLInputElement &&
      (element.type === 'checkbox' || element.type === 'radio')
        ? element.checked
          ? 'true'
          : 'false'
        : element.value.slice(0, MAX_FIELD_VALUE_CHARS);
    const options =
      element instanceof HTMLSelectElement
        ? [...element.options].slice(0, MAX_SELECT_OPTIONS).map((opt) => ({
            value: opt.value,
            label: opt.text.trim() || opt.value,
          }))
        : undefined;

    const dto: CopilotPageFieldDto = { fieldKey, label, tag: typedTag };
    if (element.name) {
      dto.name = element.name;
    }
    if (element.id) {
      dto.id = element.id;
    }
    if (element instanceof HTMLInputElement) {
      dto.inputType = element.type || 'text';
    }
    if ('placeholder' in element && element.placeholder) {
      dto.placeholder = element.placeholder.slice(0, 120);
    }
    if (element.required) {
      dto.required = true;
    }
    if (currentValue) {
      dto.currentValue = currentValue;
    }
    if (options && options.length > 0) {
      dto.options = options;
    }
    return dto;
  });

  return {
    title: doc.title.trim().slice(0, 160),
    headings,
    visibleTextExcerpt: extractVisibleTextExcerpt(doc),
    fields,
    capturedAt: new Date().toISOString(),
  };
}

function setDescriptorValue(proto: object, el: FillableControl, nextValue: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  const rawSetter: unknown = descriptor ? Reflect.get(descriptor, 'set') : null;
  if (typeof rawSetter === 'function') {
    Reflect.apply(rawSetter, el, [nextValue]);
  } else {
    el.value = nextValue;
  }
}

function setNativeControlValue(el: FillableControl, nextValue: string): boolean {
  if (el instanceof HTMLInputElement) {
    if (el.type === 'checkbox' || el.type === 'radio') {
      const normalized = nextValue.trim().toLowerCase();
      el.checked = normalized === 'true' || normalized === '1' || normalized === 'yes';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    setDescriptorValue(HTMLInputElement.prototype, el, nextValue);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  if (el instanceof HTMLTextAreaElement) {
    setDescriptorValue(HTMLTextAreaElement.prototype, el, nextValue);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  const trimmed = nextValue.trim().toLowerCase();
  const match = [...el.options].find(
    (opt) =>
      opt.value.trim().toLowerCase() === trimmed || opt.text.trim().toLowerCase() === trimmed,
  );
  if (!match) {
    return false;
  }
  setDescriptorValue(HTMLSelectElement.prototype, el, match.value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function highlightFilledControl(el: FillableControl): void {
  const prevOutline = el.style.outline;
  const prevOffset = el.style.outlineOffset;
  el.style.outline = '2px solid #6D28D9';
  el.style.outlineOffset = '2px';
  if (typeof window !== 'undefined') {
    window.setTimeout(() => {
      el.style.outline = prevOutline;
      el.style.outlineOffset = prevOffset;
    }, 2200);
  }
}

export interface SafeFormFillOutcome {
  filledCount: number;
  skippedFields: string[];
}

/**
 * Safely populates matched visible non-sensitive form fields ONLY.
 * Strictly NEVER clicks buttons or submits forms — human always reviews and submits.
 */
export function applySafeFormFill(
  doc: Document,
  items: CopilotFormFillItemDto[],
): SafeFormFillOutcome {
  const controls = collectEligibleControls(doc);
  const byKey = new Map(controls.map((c) => [c.fieldKey, c]));
  let filledCount = 0;
  const skippedFields: string[] = [];

  for (const item of items) {
    const match = byKey.get(item.fieldKey);
    if (!match || isSensitiveField(match.element, match.label)) {
      skippedFields.push(item.label || item.fieldKey);
      continue;
    }
    const ok = setNativeControlValue(match.element, item.value);
    if (ok) {
      highlightFilledControl(match.element);
      filledCount += 1;
    } else {
      skippedFields.push(item.label || item.fieldKey);
    }
  }

  return { filledCount, skippedFields };
}
