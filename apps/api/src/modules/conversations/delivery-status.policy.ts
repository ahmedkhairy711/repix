import type { DeliveryStatus } from '../channels/contracts/channel-provider.js';
import type { MessageDeliveryStatus } from '../../generated/prisma/client.js';

/** The stored statuses a reported status may replace, so delivery only moves forward. */
export function replaceableDeliveryStatuses(next: DeliveryStatus): MessageDeliveryStatus[] {
  switch (next) {
    case 'sent':
      return ['pending'];
    case 'delivered':
      return ['pending', 'sent'];
    case 'read':
      return ['pending', 'sent', 'delivered'];
    case 'failed':
      return ['pending', 'sent'];
    default: {
      const unreachable: never = next;
      return unreachable;
    }
  }
}
