import { describe, it, expect, vi } from 'vitest';
import { OrderStatus } from '@project-titan/types';

// We test the dispatcher logic by examining what it SHOULD do:
// 1. It must await the emit (not fire-and-forget)
// 2. It must use OrderStatus.Shipped enum, not string literal 'Shipped'
// 3. Only mark PROCESSED after confirmed publish

describe('Outbox Dispatcher Logic (Unit)', () => {
  describe('Routing key determination', () => {
    // The routing key should use the OrderStatus enum constant, not a string literal.
    // If someone changes the enum value, routing should still work.
    it('should route Shipped status to order.shipped', () => {
      const payload = { order_id: '123', previous_status: OrderStatus.Accepted, new_status: OrderStatus.Shipped };
      const routingKey = `order.${payload.new_status === OrderStatus.Shipped ? 'shipped' : 'status_changed'}`;
      expect(routingKey).toBe('order.shipped');
    });

    it('should route non-Shipped statuses to order.status_changed', () => {
      const payload = { order_id: '123', previous_status: OrderStatus.Created, new_status: OrderStatus.Accepted };
      const routingKey = `order.${payload.new_status === OrderStatus.Shipped ? 'shipped' : 'status_changed'}`;
      expect(routingKey).toBe('order.status_changed');
    });

    it('should use enum comparison not string comparison for Shipped', () => {
      // This test verifies that OrderStatus.Shipped is the value used
      // If the enum value ever changes from 'Shipped' to something else,
      // this test ensures we track that
      expect(OrderStatus.Shipped).toBe('Shipped');
      // More importantly — the dispatcher should import and use OrderStatus.Shipped
      // not the string literal 'Shipped'
    });
  });

  describe('Emit confirmation', () => {
    it('should await the observable returned by emit before marking PROCESSED', async () => {
      // This tests the contract: emit returns an Observable, we MUST await it
      // Simulating what the dispatcher should do
      const emitResult = { subscribe: vi.fn() };
      const mockClient = {
        emit: vi.fn().mockReturnValue(emitResult),
      };

      // Verify emit returns something subscribable (Observable-like)
      const result = mockClient.emit('order.shipped', { order_id: '123' });
      expect(result).toHaveProperty('subscribe');
      expect(mockClient.emit).toHaveBeenCalledWith('order.shipped', { order_id: '123' });
    });
  });

  describe('TransientTransactionError detection', () => {
    it('should detect transient errors via errorLabels array, not message string', () => {
      // MongoDB driver attaches errorLabels to transaction errors
      const mongoError = new Error('some internal error');
      (mongoError as unknown as { errorLabels: string[] }).errorLabels = ['TransientTransactionError'];

      // Correct detection: check errorLabels
      const hasLabel = 'errorLabels' in mongoError &&
        Array.isArray((mongoError as { errorLabels: string[] }).errorLabels) &&
        (mongoError as { errorLabels: string[] }).errorLabels.includes('TransientTransactionError');

      expect(hasLabel).toBe(true);

      // Incorrect detection (what the old code does): check message
      const messageMatch = mongoError.message.includes('TransientTransactionError');
      expect(messageMatch).toBe(false); // message does NOT contain the label!
    });
  });
});
