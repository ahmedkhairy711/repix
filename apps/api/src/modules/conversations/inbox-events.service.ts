import { Injectable, type MessageEvent, type OnModuleDestroy } from '@nestjs/common';
import type { InboxRealtimeEvent } from '@repix/contracts';
import { filter, interval, map, merge, type Observable, Subject } from 'rxjs';

interface TenantInboxEnvelope {
  tenantId: string;
  event: InboxRealtimeEvent;
}

const HEARTBEAT_INTERVAL_MS = 25_000;

/**
 * In-process tenant-scoped SSE broadcast bus for Unified Inbox real-time updates (`026`).
 * Carries opaque IDs only (zero customer PII) and enforces strict tenantId filtering per subscriber.
 */
@Injectable()
export class InboxEventsService implements OnModuleDestroy {
  private readonly stream$ = new Subject<TenantInboxEnvelope>();

  publish(tenantId: string, event: InboxRealtimeEvent): void {
    this.stream$.next({ tenantId, event });
  }

  subscribe(tenantId: string): Observable<MessageEvent> {
    const tenantEvents$ = this.stream$.pipe(
      filter((envelope) => envelope.tenantId === tenantId),
      map((envelope): MessageEvent => ({ data: envelope.event })),
    );

    const heartbeats$ = interval(HEARTBEAT_INTERVAL_MS).pipe(
      map((): MessageEvent => ({
        data: {
          type: 'heartbeat',
          timestamp: new Date().toISOString(),
        } satisfies InboxRealtimeEvent,
      })),
    );

    return merge(tenantEvents$, heartbeats$);
  }

  onModuleDestroy(): void {
    this.stream$.complete();
  }
}
