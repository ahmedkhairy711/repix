import { decodeConversationCursor, encodeConversationCursor } from './conversation-cursor.js';

describe('conversation cursor', () => {
  it('round-trips', () => {
    const cursor = {
      lastMessageAt: new Date('2026-11-01T10:00:00.000Z'),
      id: '3e69dd64-c660-435d-b1bf-8f8c5c74079a',
    };
    expect(decodeConversationCursor(encodeConversationCursor(cursor))).toEqual(cursor);
  });

  it('rejects values it did not issue', () => {
    for (const raw of ['', 'abc', Buffer.from('not-a-date|x').toString('base64url')]) {
      expect(decodeConversationCursor(raw)).toBeNull();
    }
  });
});
