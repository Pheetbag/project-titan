import { OrderStatus } from '@project-titan/types';

export const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.Created]: [OrderStatus.Accepted, OrderStatus.Rejected],
  [OrderStatus.Accepted]: [OrderStatus.Rejected, OrderStatus.ShippingInProgress],
  [OrderStatus.ShippingInProgress]: [OrderStatus.Shipped],
  [OrderStatus.Shipped]: [],
  [OrderStatus.Rejected]: [],
};

export function validateTransition(
  currentStatus: OrderStatus,
  targetStatus: OrderStatus,
): boolean {
  const allowedTargets = VALID_TRANSITIONS[currentStatus];
  return allowedTargets.includes(targetStatus);
}
