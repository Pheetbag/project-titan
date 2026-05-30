# Data Model: Marketplace Order & Invoice Management

**Feature Branch**: `001-order-invoice-marketplace`
**Date**: 2026-05-31

## Entity Overview

```mermaid
erDiagram
    ORDER {
        ObjectId _id PK "Auto-generated order ID"
        double price "Unit price > 0"
        int quantity "Quantity >= 1"
        string product_id "Opaque product reference"
        string customer_id "Opaque customer reference"
        string seller_id "Opaque seller reference"
        OrderStatus status "Enum: state machine controlled"
        Date createdAt "Auto-managed timestamp"
        Date updatedAt "Auto-managed timestamp"
    }

    OUTBOX_EVENT {
        ObjectId _id PK "Auto-generated event ID"
        string aggregateId "References Order._id"
        string eventType "e.g. OrderShipped"
        object payload "Embedded event data"
        OutboxStatus status "PENDING | PROCESSING | PROCESSED"
        Date lockedAt "Nullable — set during processing"
        Date createdAt "Auto-managed timestamp"
    }

    INVOICE {
        ObjectId _id PK "Auto-generated invoice ID"
        string order_id UK "Unique — natural idempotency key"
        boolean order_shipped "Set by event consumer"
        string file_uri "Set by file upload — nullable"
        Date sent_timestamp "Set when both conditions met — nullable"
        Date createdAt "Auto-managed timestamp"
        Date updatedAt "Auto-managed timestamp"
    }

    ORDER ||--o{ OUTBOX_EVENT : "atomic transaction creates"
    OUTBOX_EVENT }o--o| INVOICE : "async via RabbitMQ"
```

---

## Entity: Order

**Database**: `orders_db`
**Collection**: `orders`
**Owned by**: Orders Service

### Fields

| Field | Type | Required | Constraints | Description |
|-------|------|----------|-------------|-------------|
| `_id` | `ObjectId` | Auto | Primary key | Unique order identifier |
| `price` | `Number` | Yes | `> 0` | Unit price per item (total order value = price × quantity) |
| `quantity` | `Number` | Yes | `>= 1`, integer | Quantity ordered |
| `product_id` | `String` | Yes | Non-empty | Opaque product reference |
| `customer_id` | `String` | Yes | Non-empty | Opaque customer reference |
| `seller_id` | `String` | Yes | Non-empty | Opaque seller reference |
| `status` | `String` (Enum) | Yes | One of `OrderStatus` values | Current state in lifecycle |
| `createdAt` | `Date` | Auto | Mongoose timestamps | Creation timestamp |
| `updatedAt` | `Date` | Auto | Mongoose timestamps | Last modification timestamp |

### Indexes

| Index | Fields | Options | Purpose |
|-------|--------|---------|---------|
| Seller listing | `{ seller_id: 1, createdAt: -1 }` | — | Efficient seller order list queries |
| Customer listing | `{ customer_id: 1, createdAt: -1 }` | — | Efficient customer order list queries |

### State Machine: `OrderStatus`

```typescript
enum OrderStatus {
  Created = 'Created',
  Accepted = 'Accepted',
  Rejected = 'Rejected',
  ShippingInProgress = 'Shipping in progress',
  Shipped = 'Shipped',
}
```

**Valid Transitions:**

```
Created → Accepted
Created → Rejected
Accepted → Rejected
Accepted → Shipping in progress
Shipping in progress → Shipped
```

**Terminal States**: `Rejected`, `Shipped` (no outgoing transitions)

**Transition Map (implementation):**

```typescript
const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.Created]: [OrderStatus.Accepted, OrderStatus.Rejected],
  [OrderStatus.Accepted]: [OrderStatus.Rejected, OrderStatus.ShippingInProgress],
  [OrderStatus.ShippingInProgress]: [OrderStatus.Shipped],
  [OrderStatus.Shipped]: [],
  [OrderStatus.Rejected]: [],
};
```

---

## Entity: OutboxEvent

**Database**: `orders_db`
**Collection**: `outbox`
**Owned by**: Orders Service (OutboxModule)

### Fields

| Field | Type | Required | Constraints | Description |
|-------|------|----------|-------------|-------------|
| `_id` | `ObjectId` | Auto | Primary key | Unique event identifier |
| `aggregateId` | `String` | Yes | References `orders._id` | Source order ID |
| `eventType` | `String` | Yes | Non-empty | Domain event type (e.g., `OrderShipped`) |
| `payload` | `Object` | Yes | Embedded JSON | Event data (order_id, customer_id, status) |
| `status` | `String` (Enum) | Yes | `PENDING \| PROCESSING \| PROCESSED` | Processing state |
| `lockedAt` | `Date` | No | Nullable | Timestamp when locked by dispatcher |
| `createdAt` | `Date` | Auto | Mongoose timestamps | Creation timestamp |

### Indexes

| Index | Fields | Options | Purpose |
|-------|--------|---------|---------|
| Polling index | `{ status: 1, lockedAt: 1, createdAt: 1 }` | — | Optimized dispatcher query for PENDING + stuck PROCESSING |
| TTL cleanup | `{ createdAt: 1 }` | `expireAfterSeconds: 604800` | Auto-delete PROCESSED events after 7 days |

### Outbox Status Enum

```typescript
enum OutboxStatus {
  Pending = 'PENDING',
  Processing = 'PROCESSING',
  Processed = 'PROCESSED',
}
```

### Dispatcher Query Pattern

```typescript
// Find next event to process (PENDING or stuck PROCESSING > 5 min)
const staleThreshold = new Date(Date.now() - 5 * 60 * 1000);
db.outbox.findOneAndUpdate(
  {
    $or: [
      { status: 'PENDING' },
      { status: 'PROCESSING', lockedAt: { $lt: staleThreshold } }
    ]
  },
  { $set: { status: 'PROCESSING', lockedAt: new Date() } },
  { sort: { createdAt: 1 }, returnDocument: 'after' }
);
```

---

## Entity: Invoice

**Database**: `invoices_db`
**Collection**: `invoices`
**Owned by**: Invoice Service

### Fields

| Field | Type | Required | Constraints | Description |
|-------|------|----------|-------------|-------------|
| `_id` | `ObjectId` | Auto | Primary key | Unique invoice identifier |
| `order_id` | `String` | Yes | Unique index | Natural key linking to order |
| `order_shipped` | `Boolean` | No | Default `false` | Set `true` by event consumer |
| `file_uri` | `String` | No | Nullable | Storage path set by upload |
| `sent_timestamp` | `Date` | No | Nullable | Set when dispatch conditions met |
| `createdAt` | `Date` | Auto | Mongoose timestamps | Creation timestamp |
| `updatedAt` | `Date` | Auto | Mongoose timestamps | Last modification timestamp |

### Indexes

| Index | Fields | Options | Purpose |
|-------|--------|---------|---------|
| Idempotency | `{ order_id: 1 }` | `unique: true` | One invoice per order; upsert key |
| Listing | `{ sent_timestamp: -1 }` | — | List invoices sorted by dispatch date |

### Dispatch Logic (pseudocode)

```typescript
// After any upsert (event or upload), check dispatch condition:
const result = await InvoiceModel.findOneAndUpdate(
  { order_id, order_shipped: true, file_uri: { $ne: null }, sent_timestamp: null },
  { $set: { sent_timestamp: new Date() } },
  { returnDocument: 'after' }
);
// If result is non-null, dispatch just occurred (log it)
```

---

## Domain Events

### OrderStatusChanged

Published to RabbitMQ via the outbox pattern on every successful order state transition.

```typescript
interface OrderStatusChangedEvent {
  order_id: string;
  previous_status: OrderStatus;
  new_status: OrderStatus;
  customer_id: string;
  seller_id: string;
  timestamp: string; // ISO 8601
}
```

**Exchange**: `orders.exchange` (topic)
**Routing Key**: `order.<new_status_lowercase>` (e.g., `order.shipped`, `order.accepted`)

> Note: The Invoice Service only subscribes to `order.shipped` events. Other events are published for future extensibility but have no current consumer.

---

## Validation Rules

### Create Order (POST /orders)

| Field | Rule |
|-------|------|
| `price` | Required, number, `> 0` |
| `quantity` | Required, integer, `>= 1` |
| `product_id` | Required, non-empty string |
| `customer_id` | Required, non-empty string |
| `seller_id` | Required, non-empty string |

### Update Order Status (PATCH /orders/:id)

| Field | Rule |
|-------|------|
| `status` | Required, must be a valid `OrderStatus` enum value |
| Transition | Must be valid per state machine (checked at service layer) |

### Upload Invoice (POST /invoices/:orderId/upload)

| Field | Rule |
|-------|------|
| File | Required, must be PDF (MIME type `application/pdf`) |
| `orderId` | Required, non-empty string. Treated as opaque reference — no cross-service existence check. |
| Uniqueness | No existing invoice with `file_uri` set for this `order_id` (enforced by upsert + conflict check) |
