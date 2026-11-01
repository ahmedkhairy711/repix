export interface ConversationCursor {
  lastMessageAt: Date;
  id: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeConversationCursor(cursor: ConversationCursor): string {
  return Buffer.from(`${cursor.lastMessageAt.toISOString()}|${cursor.id}`, 'utf8').toString(
    'base64url',
  );
}

/** Null for anything that is not a cursor this API issued. */
export function decodeConversationCursor(raw: string): ConversationCursor | null {
  const [time, id, ...rest] = Buffer.from(raw, 'base64url').toString('utf8').split('|');
  if (!time || !id || rest.length > 0 || !UUID.test(id)) {
    return null;
  }
  const lastMessageAt = new Date(time);
  return Number.isNaN(lastMessageAt.getTime()) ? null : { lastMessageAt, id };
}
