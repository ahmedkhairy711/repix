import type {
  KnowledgeEntryType,
  KnowledgeTyped,
  KnowledgeTypedWithPending,
  PolicyKind,
  PriceKind,
  ServicePrice,
  WeeklyHours,
} from '@repix/contracts';
import { KnowledgeFieldError } from '@repix/contracts';
import { ALL_CLOSED_HOURS } from '@/components/weekly-hours-editor';
import { parsePounds, toPoundsInput } from './price';

/** Editable form values. Text stays text until saving, so typing is never blocked. */
export type EntryForm =
  | {
      type: 'service';
      name: string;
      description: string;
      group: string;
      duration: string;
      priceKind: PriceKind;
      amount: string;
      min: string;
      max: string;
    }
  | { type: 'faq'; question: string; answer: string }
  | { type: 'policy'; kind: PolicyKind; title: string; body: string }
  | {
      type: 'branch';
      name: string;
      area: string;
      streetAddress: string;
      mapLink: string;
      phone: string;
      ownHours: boolean;
      hours: WeeklyHours;
    }
  | { type: 'closure'; title: string; startsOn: string; endsOn: string; branchId: string };

export function emptyForm(type: KnowledgeEntryType, today: string): EntryForm {
  switch (type) {
    case 'service':
      return {
        type,
        name: '',
        description: '',
        group: '',
        duration: '',
        priceKind: 'fixed',
        amount: '',
        min: '',
        max: '',
      };
    case 'faq':
      return { type, question: '', answer: '' };
    case 'policy':
      return { type, kind: 'booking', title: '', body: '' };
    case 'branch':
      return {
        type,
        name: '',
        area: '',
        streetAddress: '',
        mapLink: '',
        phone: '',
        ownHours: false,
        hours: ALL_CLOSED_HOURS,
      };
    case 'closure':
      return { type, title: '', startsOn: today, endsOn: today, branchId: '' };
    default: {
      const unreachable: never = type;
      return unreachable;
    }
  }
}

/** The newest text of an entry: its pending changes when there are some. */
export function latestOf(entry: KnowledgeTypedWithPending): KnowledgeTyped {
  switch (entry.type) {
    case 'service':
      return { type: entry.type, content: entry.pendingContent ?? entry.content };
    case 'faq':
      return { type: entry.type, content: entry.pendingContent ?? entry.content };
    case 'policy':
      return { type: entry.type, content: entry.pendingContent ?? entry.content };
    case 'branch':
      return { type: entry.type, content: entry.pendingContent ?? entry.content };
    case 'closure':
      return { type: entry.type, content: entry.pendingContent ?? entry.content };
    default: {
      const unreachable: never = entry;
      return unreachable;
    }
  }
}

export function formFromEntry(entry: KnowledgeTyped): EntryForm {
  switch (entry.type) {
    case 'service': {
      const { price } = entry.content;
      return {
        type: 'service',
        name: entry.content.name,
        description: entry.content.description ?? '',
        group: entry.content.group ?? '',
        duration:
          entry.content.durationMinutes === null ? '' : String(entry.content.durationMinutes),
        priceKind: price.kind,
        amount:
          price.kind === 'fixed' || price.kind === 'from' ? toPoundsInput(price.amountMinor) : '',
        min: price.kind === 'range' ? toPoundsInput(price.minMinor) : '',
        max: price.kind === 'range' ? toPoundsInput(price.maxMinor) : '',
      };
    }
    case 'faq':
      return { type: 'faq', ...entry.content };
    case 'policy':
      return { type: 'policy', ...entry.content };
    case 'branch':
      return {
        type: 'branch',
        name: entry.content.name,
        area: entry.content.area,
        streetAddress: entry.content.streetAddress ?? '',
        mapLink: entry.content.mapLink ?? '',
        phone: entry.content.phone ?? '',
        ownHours: entry.content.workingHours !== null,
        hours: entry.content.workingHours ?? ALL_CLOSED_HOURS,
      };
    case 'closure':
      return { type: 'closure', ...entry.content, branchId: entry.content.branchId ?? '' };
    default: {
      const unreachable: never = entry;
      return unreachable;
    }
  }
}

export type ContentResult =
  { ok: true; entry: KnowledgeTyped } | { ok: false; details: Record<string, string[]> };

type PriceResult =
  { ok: true; price: ServicePrice } | { ok: false; details: Record<string, string[]> };

function priceFrom(form: Extract<EntryForm, { type: 'service' }>): PriceResult {
  const invalid = {
    ok: false as const,
    details: { 'content.price': [KnowledgeFieldError.InvalidPrice] },
  };
  switch (form.priceKind) {
    case 'fixed':
    case 'from': {
      const amountMinor = parsePounds(form.amount);
      return amountMinor === null
        ? invalid
        : { ok: true, price: { kind: form.priceKind, amountMinor } };
    }
    case 'range': {
      const minMinor = parsePounds(form.min);
      const maxMinor = parsePounds(form.max);
      return minMinor === null || maxMinor === null
        ? invalid
        : { ok: true, price: { kind: 'range', minMinor, maxMinor } };
    }
    case 'on_request':
      return { ok: true, price: { kind: 'on_request' } };
    default: {
      const unreachable: never = form.priceKind;
      return unreachable;
    }
  }
}

/**
 * Turns the form into content for the API. Only what the browser cannot send as-is (amounts and
 * durations typed as text) is checked here; the API validates everything else and returns codes.
 */
export function contentFromForm(form: EntryForm): ContentResult {
  switch (form.type) {
    case 'service': {
      const price = priceFrom(form);
      if (!price.ok) {
        return price;
      }
      const duration = form.duration.trim();
      if (duration && !/^\d+$/.test(duration)) {
        return {
          ok: false,
          details: { 'content.durationMinutes': [KnowledgeFieldError.InvalidDuration] },
        };
      }
      return {
        ok: true,
        entry: {
          type: 'service',
          content: {
            name: form.name,
            description: form.description || null,
            group: form.group || null,
            durationMinutes: duration ? Number(duration) : null,
            price: price.price,
          },
        },
      };
    }
    case 'faq':
      return {
        ok: true,
        entry: { type: 'faq', content: { question: form.question, answer: form.answer } },
      };
    case 'policy':
      return {
        ok: true,
        entry: { type: 'policy', content: { kind: form.kind, title: form.title, body: form.body } },
      };
    case 'branch':
      return {
        ok: true,
        entry: {
          type: 'branch',
          content: {
            name: form.name,
            area: form.area,
            streetAddress: form.streetAddress || null,
            mapLink: form.mapLink || null,
            phone: form.phone || null,
            workingHours: form.ownHours ? form.hours : null,
          },
        },
      };
    case 'closure':
      return {
        ok: true,
        entry: {
          type: 'closure',
          content: {
            title: form.title,
            startsOn: form.startsOn,
            endsOn: form.endsOn,
            branchId: form.branchId || null,
          },
        },
      };
    default: {
      const unreachable: never = form;
      return unreachable;
    }
  }
}
