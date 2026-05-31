import { describe, it, expect } from 'vitest';
import { OrderStatus } from '@project-titan/types';
import { validateTransition, VALID_TRANSITIONS } from './orders.state-machine';

describe('Order State Machine', () => {
  describe('validateTransition', () => {
    it('should allow Created → Accepted', () => {
      expect(validateTransition(OrderStatus.Created, OrderStatus.Accepted)).toBe(true);
    });

    it('should allow Created → Rejected', () => {
      expect(validateTransition(OrderStatus.Created, OrderStatus.Rejected)).toBe(true);
    });

    it('should allow Accepted → Rejected', () => {
      expect(validateTransition(OrderStatus.Accepted, OrderStatus.Rejected)).toBe(true);
    });

    it('should allow Accepted → ShippingInProgress', () => {
      expect(validateTransition(OrderStatus.Accepted, OrderStatus.ShippingInProgress)).toBe(true);
    });

    it('should allow ShippingInProgress → Shipped', () => {
      expect(validateTransition(OrderStatus.ShippingInProgress, OrderStatus.Shipped)).toBe(true);
    });

    it('should reject Shipped → any', () => {
      expect(validateTransition(OrderStatus.Shipped, OrderStatus.Created)).toBe(false);
      expect(validateTransition(OrderStatus.Shipped, OrderStatus.Accepted)).toBe(false);
      expect(validateTransition(OrderStatus.Shipped, OrderStatus.Rejected)).toBe(false);
      expect(validateTransition(OrderStatus.Shipped, OrderStatus.ShippingInProgress)).toBe(false);
    });

    it('should reject Rejected → any', () => {
      expect(validateTransition(OrderStatus.Rejected, OrderStatus.Created)).toBe(false);
      expect(validateTransition(OrderStatus.Rejected, OrderStatus.Accepted)).toBe(false);
      expect(validateTransition(OrderStatus.Rejected, OrderStatus.ShippingInProgress)).toBe(false);
      expect(validateTransition(OrderStatus.Rejected, OrderStatus.Shipped)).toBe(false);
    });

    it('should reject Created → Shipped (skip)', () => {
      expect(validateTransition(OrderStatus.Created, OrderStatus.Shipped)).toBe(false);
    });

    it('should reject Created → ShippingInProgress (skip)', () => {
      expect(validateTransition(OrderStatus.Created, OrderStatus.ShippingInProgress)).toBe(false);
    });

    it('should reject ShippingInProgress → Rejected', () => {
      expect(validateTransition(OrderStatus.ShippingInProgress, OrderStatus.Rejected)).toBe(false);
    });

    it('should reject ShippingInProgress → Accepted', () => {
      expect(validateTransition(OrderStatus.ShippingInProgress, OrderStatus.Accepted)).toBe(false);
    });
  });

  describe('VALID_TRANSITIONS', () => {
    it('should have entries for all statuses', () => {
      const allStatuses = Object.values(OrderStatus);
      allStatuses.forEach((status) => {
        expect(VALID_TRANSITIONS[status]).toBeDefined();
      });
    });

    it('terminal states should have empty transition arrays', () => {
      expect(VALID_TRANSITIONS[OrderStatus.Shipped]).toEqual([]);
      expect(VALID_TRANSITIONS[OrderStatus.Rejected]).toEqual([]);
    });
  });
});
