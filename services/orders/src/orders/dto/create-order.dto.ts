import { z } from 'zod';

export const createOrderSchema = z.object({
  price: z.number().positive(),
  quantity: z.number().int().min(1),
  product_id: z.string().min(1),
  customer_id: z.string().min(1),
  seller_id: z.string().min(1),
});

export type CreateOrderDto = z.infer<typeof createOrderSchema>;
