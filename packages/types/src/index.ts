export enum OrderStatus {
  Created = 'Created',
  Accepted = 'Accepted',
  Rejected = 'Rejected',
  ShippingInProgress = 'Shipping in progress',
  Shipped = 'Shipped',
}

export interface Order {
  orderId: string;
  price: number;
  quantity: number;
  productId: string;
  customerId: string;
  sellerId: string;
  status: OrderStatus;
}

export interface Invoice {
  invoiceId: string;
  orderId: string;
  sentTimestamp: Date | null;
  invoiceFile: string | null;
}
