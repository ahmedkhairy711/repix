import { replyWindow } from './reply-window.js';

const now = new Date('2026-11-02T12:00:00.000Z');

describe('replyWindow', () => {
  it('stays open for 24 hours after the last WhatsApp customer message', () => {
    expect(replyWindow('whatsapp', new Date('2026-11-01T12:00:01.000Z'), now)).toEqual({
      closesAt: new Date('2026-11-02T12:00:01.000Z'),
      open: true,
    });
    expect(replyWindow('whatsapp', new Date('2026-11-01T12:00:00.000Z'), now).open).toBe(false);
  });

  it('is closed on WhatsApp when the customer never wrote', () => {
    expect(replyWindow('whatsapp', null, now)).toEqual({ closesAt: null, open: false });
  });

  it('applies the same 24-hour standard messaging window to Messenger', () => {
    expect(replyWindow('messenger', new Date('2026-11-01T12:00:01.000Z'), now)).toEqual({
      closesAt: new Date('2026-11-02T12:00:01.000Z'),
      open: true,
    });
    expect(replyWindow('messenger', new Date('2026-11-01T12:00:00.000Z'), now).open).toBe(false);
    expect(replyWindow('messenger', null, now)).toEqual({ closesAt: null, open: false });
  });
});
