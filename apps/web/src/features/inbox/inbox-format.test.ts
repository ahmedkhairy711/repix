import type { ConversationSummaryDto } from '@repix/contracts';
import { describe, expect, it } from 'vitest';
import { contactHandle, contactName, formatDayLabel, formatListTime } from './inbox-format';

const now = new Date(2026, 10, 4, 15, 0);

function conversation(displayName: string | null, id = '201000000001'): ConversationSummaryDto {
  return {
    id: 'c1',
    status: 'open',
    version: 1,
    channel: { id: 'ch1', provider: 'whatsapp', displayName: 'Noor' },
    contact: { id: 'k1', displayName, externalContactId: id },
    lastMessage: null,
    lastMessageAt: null,
    replyWindowClosesAt: null,
    replyWindowOpen: true,
    unreadCount: 0,
  };
}

describe('inbox formatting', () => {
  it('shows a time today, a weekday this week, and a date before that', () => {
    expect(formatListTime(new Date(2026, 10, 4, 9, 5).toISOString(), 'en', now)).toMatch(/9:05/);
    expect(formatListTime(new Date(2026, 10, 2, 9, 5).toISOString(), 'en', now)).toBe('Mon');
    expect(formatListTime(new Date(2026, 9, 20, 9, 5).toISOString(), 'en', now)).toBe('20 Oct');
  });

  it('labels today and yesterday in both languages', () => {
    expect(formatDayLabel(new Date(2026, 10, 4, 1).toISOString(), 'en', now)).toBe('Today');
    expect(formatDayLabel(new Date(2026, 10, 3, 1).toISOString(), 'en', now)).toBe('Yesterday');
    expect(formatDayLabel(new Date(2026, 10, 4, 1).toISOString(), 'ar', now)).toBe('اليوم');
  });

  it('falls back to the phone number for unnamed WhatsApp contacts', () => {
    expect(contactName(conversation('Mona'))).toBe('Mona');
    expect(contactName(conversation(null))).toBe('+201000000001');
    expect(contactHandle(conversation(null, 'psid-1'))).toBe('psid-1');
  });
});
