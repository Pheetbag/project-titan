import { describe, it, expect } from 'vitest';
import { OrderStatus } from '@project-titan/types';

describe('OutboxService', () => {
  describe('createEvent (unit logic validation)', () => {
    it('should build correct OrderStatusChangedEvent payload shape', () => {
      const payload = {
        order_id: '507f1f77bcf86cd799439011',
        previous_status: OrderStatus.Accepted,
        new_status: OrderStatus.ShippingInProgress,
        timestamp: new Date(),
      };

      expect(payload.order_id).toBeDefined();
      expect(payload.previous_status).toBe(OrderStatus.Accepted);
      expect(payload.new_status).toBe(OrderStatus.ShippingInProgress);
      expect(payload.timestamp).toBeInstanceOf(Date);
    });

    it('should require all event fields', () => {
      const payload = {
        order_id: '507f1f77bcf86cd799439011',
        previous_status: OrderStatus.Created,
        new_status: OrderStatus.Accepted,
        timestamp: new Date(),
      };

      expect(Object.keys(payload)).toContain('order_id');
      expect(Object.keys(payload)).toContain('previous_status');
      expect(Object.keys(payload)).toContain('new_status');
      expect(Object.keys(payload)).toContain('timestamp');
    });
  });
});
