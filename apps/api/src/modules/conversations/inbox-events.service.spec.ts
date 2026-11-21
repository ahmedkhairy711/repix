import type { MessageEvent } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { InboxEventsService } from './inbox-events.service.js';

describe('InboxEventsService (026-inbox-realtime-sse)', () => {
  it('delivers events exclusively to subscribers of the matching tenantId', () => {
    const service = new InboxEventsService();
    const tenantAEvents: MessageEvent[] = [];
    const tenantBEvents: MessageEvent[] = [];

    const subA = service.subscribe('tenant-a').subscribe((evt) => tenantAEvents.push(evt));
    const subB = service.subscribe('tenant-b').subscribe((evt) => tenantBEvents.push(evt));

    service.publish('tenant-a', {
      type: 'message.created',
      conversationId: 'conv-1',
      messageId: 'msg-1',
    });
    service.publish('tenant-b', {
      type: 'conversation.updated',
      conversationId: 'conv-2',
    });

    expect(tenantAEvents).toHaveLength(1);
    expect(tenantAEvents[0]?.data).toEqual({
      type: 'message.created',
      conversationId: 'conv-1',
      messageId: 'msg-1',
    });

    expect(tenantBEvents).toHaveLength(1);
    expect(tenantBEvents[0]?.data).toEqual({
      type: 'conversation.updated',
      conversationId: 'conv-2',
    });

    subA.unsubscribe();
    subB.unsubscribe();
    service.onModuleDestroy();
  });
});
