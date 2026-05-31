import { describe, it, expect } from 'vitest';
import { createOrderSchema } from './create-order.dto';

describe('CreateOrderDto (Zod schema)', () => {
  it('should accept a valid payload', () => {
    const result = createOrderSchema.safeParse({
      price: 149.99,
      quantity: 2,
      product_id: 'prod_88321',
      customer_id: 'cust_4490',
      seller_id: 'sell_102',
    });
    expect(result.success).toBe(true);
  });

  it('should reject missing fields', () => {
    const result = createOrderSchema.safeParse({});
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.length).toBeGreaterThanOrEqual(5);
    }
  });

  it('should reject price <= 0', () => {
    const result = createOrderSchema.safeParse({
      price: 0,
      quantity: 1,
      product_id: 'prod_1',
      customer_id: 'cust_1',
      seller_id: 'sell_1',
    });
    expect(result.success).toBe(false);

    const negativeResult = createOrderSchema.safeParse({
      price: -10,
      quantity: 1,
      product_id: 'prod_1',
      customer_id: 'cust_1',
      seller_id: 'sell_1',
    });
    expect(negativeResult.success).toBe(false);
  });

  it('should reject quantity < 1', () => {
    const result = createOrderSchema.safeParse({
      price: 10,
      quantity: 0,
      product_id: 'prod_1',
      customer_id: 'cust_1',
      seller_id: 'sell_1',
    });
    expect(result.success).toBe(false);
  });

  it('should reject non-integer quantity', () => {
    const result = createOrderSchema.safeParse({
      price: 10,
      quantity: 1.5,
      product_id: 'prod_1',
      customer_id: 'cust_1',
      seller_id: 'sell_1',
    });
    expect(result.success).toBe(false);
  });

  it('should reject empty product_id', () => {
    const result = createOrderSchema.safeParse({
      price: 10,
      quantity: 1,
      product_id: '',
      customer_id: 'cust_1',
      seller_id: 'sell_1',
    });
    expect(result.success).toBe(false);
  });

  it('should reject empty customer_id', () => {
    const result = createOrderSchema.safeParse({
      price: 10,
      quantity: 1,
      product_id: 'prod_1',
      customer_id: '',
      seller_id: 'sell_1',
    });
    expect(result.success).toBe(false);
  });

  it('should reject empty seller_id', () => {
    const result = createOrderSchema.safeParse({
      price: 10,
      quantity: 1,
      product_id: 'prod_1',
      customer_id: 'cust_1',
      seller_id: '',
    });
    expect(result.success).toBe(false);
  });
});
