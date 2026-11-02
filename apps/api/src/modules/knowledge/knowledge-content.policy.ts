import {
  BusinessFieldError,
  KNOWLEDGE_LIMITS,
  KNOWLEDGE_MAX_CLOSURE_DAYS,
  KNOWLEDGE_MAX_PRICE_MINOR,
  KnowledgeFieldError,
  POLICY_KINDS,
} from '@repix/contracts';
import type {
  BranchContent,
  ClosureContent,
  FaqContent,
  KnowledgeEntryType,
  PolicyContent,
  KnowledgeTyped,
  PolicyKind,
  ServiceContent,
  ServicePrice,
} from '@repix/contracts';
import { normalizePhoneNumber } from '../../common/policies/phone-number.js';
import { validateWeeklyHours } from '../../common/policies/working-hours.policy.js';
import { indexText } from './text-normalizer.js';

export type EntryValidationResult =
  { ok: true; entry: KnowledgeTyped } | { ok: false; details: Record<string, string[]> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Collects field errors while reading one content object. */
class Reader {
  readonly details: Record<string, string[]> = {};

  constructor(private readonly input: Record<string, unknown>) {}

  fail(field: string, code: string): void {
    this.details[`content.${field}`] = [code];
  }

  /** Trimmed text within the limits, or `''` after recording an error. */
  text(field: string, limits: { min?: number; max: number }): string {
    const value = this.input[field];
    const trimmed = typeof value === 'string' ? value.trim() : '';
    if (
      typeof value !== 'string' ||
      trimmed.length < (limits.min ?? 1) ||
      trimmed.length > limits.max
    ) {
      this.fail(field, KnowledgeFieldError.TextLength);
    }
    return trimmed;
  }

  /** Trimmed optional text; blank or missing becomes null. */
  optionalText(field: string, max: number): string | null {
    const value = this.input[field];
    if (value === null || value === undefined) {
      return null;
    }
    if (typeof value !== 'string') {
      this.fail(field, KnowledgeFieldError.TextLength);
      return null;
    }
    const trimmed = value.trim();
    if (trimmed.length > max) {
      this.fail(field, KnowledgeFieldError.TextLength);
    }
    return trimmed.length > 0 ? trimmed : null;
  }

  raw(field: string): unknown {
    return this.input[field];
  }

  get ok(): boolean {
    return Object.keys(this.details).length === 0;
  }
}

function isAmount(value: unknown): value is number {
  return (
    Number.isInteger(value) &&
    typeof value === 'number' &&
    value >= 0 &&
    value <= KNOWLEDGE_MAX_PRICE_MINOR
  );
}

function readPrice(reader: Reader): ServicePrice {
  const price = reader.raw('price');
  const fallback: ServicePrice = { kind: 'on_request' };
  if (!isRecord(price)) {
    reader.fail('price', KnowledgeFieldError.InvalidPrice);
    return fallback;
  }
  switch (price.kind) {
    case 'fixed':
    case 'from':
      if (!isAmount(price.amountMinor)) {
        reader.fail('price', KnowledgeFieldError.InvalidPrice);
        return fallback;
      }
      return { kind: price.kind, amountMinor: price.amountMinor };
    case 'range':
      if (!isAmount(price.minMinor) || !isAmount(price.maxMinor)) {
        reader.fail('price', KnowledgeFieldError.InvalidPrice);
        return fallback;
      }
      if (price.minMinor > price.maxMinor) {
        reader.fail('price', KnowledgeFieldError.PriceRangeOrder);
      }
      return { kind: 'range', minMinor: price.minMinor, maxMinor: price.maxMinor };
    case 'on_request':
      return fallback;
    default:
      reader.fail('price', KnowledgeFieldError.InvalidPrice);
      return fallback;
  }
}

function readService(reader: Reader): ServiceContent {
  const name = reader.text('name', KNOWLEDGE_LIMITS.name);
  const description = reader.optionalText('description', KNOWLEDGE_LIMITS.description.max);
  const group = reader.optionalText('group', KNOWLEDGE_LIMITS.group.max);
  const duration = reader.raw('durationMinutes');
  let durationMinutes: number | null = null;
  if (duration !== null && duration !== undefined) {
    const { min, max } = KNOWLEDGE_LIMITS.durationMinutes;
    if (
      typeof duration === 'number' &&
      Number.isInteger(duration) &&
      duration >= min &&
      duration <= max
    ) {
      durationMinutes = duration;
    } else {
      reader.fail('durationMinutes', KnowledgeFieldError.InvalidDuration);
    }
  }
  return { name, description, group, durationMinutes, price: readPrice(reader) };
}

function readFaq(reader: Reader): FaqContent {
  return {
    question: reader.text('question', KNOWLEDGE_LIMITS.question),
    answer: reader.text('answer', KNOWLEDGE_LIMITS.answer),
  };
}

function readPolicy(reader: Reader): PolicyContent {
  const rawKind = reader.raw('kind');
  const kind = POLICY_KINDS.find((item) => item === rawKind);
  if (!kind) {
    reader.fail('kind', KnowledgeFieldError.InvalidKind);
  }
  return {
    kind: kind ?? 'other',
    title: reader.text('title', KNOWLEDGE_LIMITS.title),
    body: reader.text('body', KNOWLEDGE_LIMITS.policyBody),
  };
}

function readMapLink(reader: Reader): string | null {
  const value = reader.optionalText('mapLink', 2048);
  if (value === null) {
    return null;
  }
  try {
    if (new URL(value).protocol === 'https:') {
      return value;
    }
  } catch {
    // Reported below.
  }
  reader.fail('mapLink', BusinessFieldError.InvalidMapLink);
  return null;
}

function readBranch(reader: Reader): BranchContent {
  const name = reader.text('name', KNOWLEDGE_LIMITS.name);
  const area = reader.text('area', KNOWLEDGE_LIMITS.area);
  const streetAddress = reader.optionalText('streetAddress', KNOWLEDGE_LIMITS.streetAddress.max);
  const mapLink = readMapLink(reader);

  const rawPhone = reader.optionalText('phone', 40);
  let phone: string | null = null;
  if (rawPhone !== null) {
    phone = normalizePhoneNumber(rawPhone);
    if (phone === null) {
      reader.fail('phone', BusinessFieldError.InvalidPhone);
    }
  }

  const rawHours = reader.raw('workingHours');
  let workingHours: BranchContent['workingHours'] = null;
  if (rawHours !== null && rawHours !== undefined) {
    const hours = validateWeeklyHours(rawHours);
    if (hours.ok) {
      workingHours = hours.hours;
    } else {
      // `hours.sun` → `content.workingHours.sun`, matching the profile's per-day codes.
      for (const [key, codes] of Object.entries(hours.details)) {
        reader.details[`content.workingHours${key.slice('hours'.length)}`] = codes;
      }
    }
  }
  return { name, area, streetAddress, mapLink, phone, workingHours };
}

/** Milliseconds since the epoch for a real calendar date, or null. */
function parseDate(value: unknown): number | null {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) {
    return null;
  }
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value ? null : time;
}

function readClosure(reader: Reader): ClosureContent {
  const title = reader.text('title', KNOWLEDGE_LIMITS.title);
  const startsOn = reader.raw('startsOn');
  const endsOn = reader.raw('endsOn');
  const start = parseDate(startsOn);
  const end = parseDate(endsOn);
  if (start === null) {
    reader.fail('startsOn', KnowledgeFieldError.InvalidDate);
  }
  if (end === null) {
    reader.fail('endsOn', KnowledgeFieldError.InvalidDate);
  }
  if (start !== null && end !== null) {
    if (end < start) {
      reader.fail('endsOn', KnowledgeFieldError.DateOrder);
    } else if ((end - start) / DAY_MS > KNOWLEDGE_MAX_CLOSURE_DAYS) {
      reader.fail('endsOn', KnowledgeFieldError.DateSpan);
    }
  }
  const branchId = reader.raw('branchId');
  if (
    branchId !== null &&
    branchId !== undefined &&
    (typeof branchId !== 'string' || !UUID.test(branchId))
  ) {
    reader.fail('branchId', KnowledgeFieldError.InvalidContent);
  }
  return {
    title,
    startsOn: typeof startsOn === 'string' ? startsOn : '',
    endsOn: typeof endsOn === 'string' ? endsOn : '',
    branchId: typeof branchId === 'string' ? branchId.toLowerCase() : null,
  };
}

function readEntry(type: KnowledgeEntryType, reader: Reader): KnowledgeTyped {
  switch (type) {
    case 'service':
      return { type, content: readService(reader) };
    case 'faq':
      return { type, content: readFaq(reader) };
    case 'policy':
      return { type, content: readPolicy(reader) };
    case 'branch':
      return { type, content: readBranch(reader) };
    case 'closure':
      return { type, content: readClosure(reader) };
    default: {
      const unreachable: never = type;
      return unreachable;
    }
  }
}

/** Validates and cleans one entry's content for its type; unknown fields are dropped. */
export function validateEntry(type: KnowledgeEntryType, input: unknown): EntryValidationResult {
  if (!isRecord(input)) {
    return { ok: false, details: { content: [KnowledgeFieldError.InvalidContent] } };
  }
  const reader = new Reader(input);
  const entry = readEntry(type, reader);
  return reader.ok ? { ok: true, entry } : { ok: false, details: reader.details };
}

// Words a customer uses for these topics, so a short question still finds the entry.
const PRICE_WORDS = 'سعر أسعار بكام تكلفة جنيه price prices cost egp';
const POLICY_WORDS: Record<PolicyKind, string> = {
  booking: 'حجز احجز مواعيد ميعاد booking book appointment reservation',
  cancellation: 'إلغاء الغي الغاء الغيت cancel cancellation',
  delivery: 'توصيل شحن دليفري delivery shipping',
  returns: 'استرجاع استبدال ترجيع return returns exchange refund',
  payment: 'دفع فيزا كاش تقسيط payment pay card cash installments',
  other: '',
};
const CLOSURE_WORDS = 'مغلق قافلين إجازة عطلة closed holiday';

function pounds(minor: number): string {
  return String(minor / 100);
}

function priceText(price: ServicePrice): string {
  switch (price.kind) {
    case 'fixed':
    case 'from':
      return pounds(price.amountMinor);
    case 'range':
      return `${pounds(price.minMinor)} ${pounds(price.maxMinor)}`;
    case 'on_request':
      return '';
    default: {
      const unreachable: never = price;
      return unreachable;
    }
  }
}

/** Normalised words to search for an approved entry. */
export function searchTextFor(
  entry: KnowledgeTyped,
  context: { branchName?: string | null } = {},
): string {
  const parts: (string | null)[] = [];
  switch (entry.type) {
    case 'service':
      parts.push(
        entry.content.name,
        entry.content.group,
        entry.content.description,
        priceText(entry.content.price),
        PRICE_WORDS,
      );
      break;
    case 'faq':
      parts.push(entry.content.question, entry.content.answer);
      break;
    case 'policy':
      parts.push(POLICY_WORDS[entry.content.kind], entry.content.title, entry.content.body);
      break;
    case 'branch':
      parts.push(entry.content.name, entry.content.area, entry.content.streetAddress);
      break;
    case 'closure':
      parts.push(entry.content.title, context.branchName ?? null, CLOSURE_WORDS);
      break;
  }
  return indexText(parts.filter((part): part is string => Boolean(part)).join(' '));
}
