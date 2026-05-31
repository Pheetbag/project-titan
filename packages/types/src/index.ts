export enum OrderStatus {
  Created = 'Created',
  Accepted = 'Accepted',
  Rejected = 'Rejected',
  ShippingInProgress = 'Shipping in progress',
  Shipped = 'Shipped',
}

export enum OutboxStatus {
  Pending = 'PENDING',
  Processing = 'PROCESSING',
  Processed = 'PROCESSED',
}

export interface Order {
  _id: string;
  price: number;
  quantity: number;
  product_id: string;
  customer_id: string;
  seller_id: string;
  status: OrderStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface Invoice {
  _id: string;
  order_id: string;
  order_shipped: boolean;
  file_uri: string | null;
  sent_timestamp: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderStatusChangedEvent {
  order_id: string;
  previous_status: OrderStatus;
  new_status: OrderStatus;
  timestamp: Date;
}
