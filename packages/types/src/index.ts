export enum OrderStatus {
  Created = 'Created',
  Accepted = 'Accepted',
  Rejected = 'Rejected',
  ShippingInProgress = 'ShippingInProgress',
  Shipped = 'Shipped',
}

export const ORDER_EVENTS_EXCHANGE = 'orders.exchange' as const;

export const ORDER_ROUTING_KEYS = {
  shipped: 'order.shipped',
  statusChanged: 'order.status_changed',
} as const;

/**
 * Wire-format event contract for order status changes.
 * Represents the JSON payload as it flows through RabbitMQ.
 * Producers serialize OrderStatus enum values to strings;
 * consumers receive them as plain strings.
 */
export interface OrderStatusChangedEvent {
  order_id: string;
  previous_status: string;
  new_status: string;
  timestamp: string;
}
