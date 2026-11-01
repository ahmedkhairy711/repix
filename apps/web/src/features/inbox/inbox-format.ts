import type { ChannelProviderKind, ConversationSummaryDto, LanguageCode } from '@repix/contracts';
import type { MessageKey } from '@/lib/i18n/messages';

const INTL_LOCALE: Record<LanguageCode, string> = { ar: 'ar-EG', en: 'en-GB' };
const DAY_MS = 24 * 60 * 60 * 1000;

export const CHANNEL_LABEL_KEYS: Record<ChannelProviderKind, MessageKey> = {
  whatsapp: 'channelWhatsApp',
  messenger: 'channelMessenger',
};

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Time today, weekday this week, otherwise a short date. */
export function formatListTime(iso: string, locale: LanguageCode, now: Date = new Date()): string {
  const date = new Date(iso);
  const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);
  const intl = INTL_LOCALE[locale];
  if (days <= 0) {
    return new Intl.DateTimeFormat(intl, { hour: 'numeric', minute: '2-digit' }).format(date);
  }
  if (days < 7) {
    return new Intl.DateTimeFormat(intl, { weekday: 'short' }).format(date);
  }
  return new Intl.DateTimeFormat(intl, { day: 'numeric', month: 'short' }).format(date);
}

export function formatMessageTime(iso: string, locale: LanguageCode): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function dayKey(iso: string): string {
  return String(startOfDay(new Date(iso)));
}

/** "Today", "Yesterday", or a full date. */
export function formatDayLabel(iso: string, locale: LanguageCode, now: Date = new Date()): string {
  const date = new Date(iso);
  const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);
  const intl = INTL_LOCALE[locale];
  if (days === 0 || days === 1) {
    const label = new Intl.RelativeTimeFormat(intl, { numeric: 'auto' }).format(-days, 'day');
    return label.charAt(0).toLocaleUpperCase(intl) + label.slice(1);
  }
  return new Intl.DateTimeFormat(intl, { day: 'numeric', month: 'long', year: 'numeric' }).format(
    date,
  );
}

/** WhatsApp contact IDs are phone numbers without the leading plus. */
export function contactHandle(conversation: ConversationSummaryDto): string {
  const id = conversation.contact.externalContactId;
  return conversation.channel.provider === 'whatsapp' && /^\d+$/.test(id) ? `+${id}` : id;
}

/** Initials source: the name, or the number's digits when there is no name. */
export function avatarName(conversation: ConversationSummaryDto): string {
  return conversation.contact.displayName ?? contactHandle(conversation).replace(/^\+/, '');
}

export function contactName(conversation: ConversationSummaryDto): string {
  return conversation.contact.displayName ?? contactHandle(conversation);
}
