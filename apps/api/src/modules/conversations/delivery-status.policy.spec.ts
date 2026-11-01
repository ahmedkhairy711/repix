import { replaceableDeliveryStatuses } from './delivery-status.policy.js';

describe('replaceableDeliveryStatuses', () => {
  it('only moves delivery forward', () => {
    expect(replaceableDeliveryStatuses('sent')).toEqual(['pending']);
    expect(replaceableDeliveryStatuses('delivered')).toEqual(['pending', 'sent']);
    expect(replaceableDeliveryStatuses('read')).toEqual(['pending', 'sent', 'delivered']);
  });

  it('never lets a failure replace a delivered or read message', () => {
    expect(replaceableDeliveryStatuses('failed')).not.toContain('delivered');
    expect(replaceableDeliveryStatuses('failed')).not.toContain('read');
  });
});
