# Orders Service

Order lifecycle management with state machine enforcement and transactional outbox event publishing.

## Overview

The Orders Service handles order creation, retrieval, and status transitions. Every state transition atomically writes to both the `orders` and `outbox_events` collections within a single MongoDB transaction, ensuring reliable event delivery to RabbitMQ.

## Folder Structure

```
src/
├── orders/
│   ├── dto/                        # Zod validation schemas
│   │   ├── create-order.dto.ts
│   │   └── update-order-status.dto.ts
│   ├── schemas/
│   │   └── order.schema.ts         # Mongoose schema + indexes
│   ├── orders.controller.ts        # REST endpoints
│   ├── orders.service.ts           # Business logic (transactional)
│   ├── orders.module.ts            # NestJS module
│   └── orders.state-machine.ts     # Pure function state validation
├── outbox/
│   ├── schemas/
│   │   └── outbox-event.schema.ts  # Outbox Mongoose schema
│   ├── outbox.service.ts           # Event creation within transactions
│   ├── outbox-dispatcher.service.ts # Polling publisher (2s interval)
│   └── outbox.module.ts            # Outbox NestJS module
├── filters/
│   └── app-error.filter.ts         # Global exception filter
├── pipes/
│   └── zod-validation.pipe.ts      # Zod → ValidationError pipe
├── app.module.ts
└── main.ts
```

## API Reference

Base URL: `http://localhost:3000`

### `POST /orders`

Create a new order.

```bash
curl -X POST http://localhost:3000/orders \
  -H "Content-Type: application/json" \
  -d '{
    "price": 29.99,
    "quantity": 1,
    "product_id": "prod_001",
    "customer_id": "cust_001",
    "seller_id": "sell_001"
  }'
```

**Response** `201 Created`:
```json
{
  "_id": "683b...",
  "price": 29.99,
  "quantity": 1,
  "product_id": "prod_001",
  "customer_id": "cust_001",
  "seller_id": "sell_001",
  "status": "Created",
  "createdAt": "2026-06-01T...",
  "updatedAt": "2026-06-01T..."
}
```

### `GET /orders`

List orders with optional filtering.

| Query Param | Description |
|-------------|-------------|
| `seller_id` | Filter by seller |

```bash
curl http://localhost:3000/orders?seller_id=sell_001
```

### `GET /orders/:id`

Get a single order by ID.

```bash
curl http://localhost:3000/orders/683b...
```

**Error** `404`: Order not found.

### `PATCH /orders/:id`

Update order status (state machine enforced).

```bash
curl -X PATCH http://localhost:3000/orders/683b... \
  -H "Content-Type: application/json" \
  -d '{"status": "Accepted"}'
```

**Error** `422`: Invalid state transition.
**Error** `404`: Order not found.

## State Machine

```
Created ──────► Accepted ──────► Shipping in progress ──────► Shipped
   │                │
   ▼                ▼
Rejected         Rejected
```

**Terminal states**: `Shipped`, `Rejected` — no further transitions allowed.

**Valid transitions**:
| From | To |
|------|-----|
| Created | Accepted |
| Created | Rejected |
| Accepted | Shipping in progress |
| Accepted | Rejected |
| Shipping in progress | Shipped |

## Transactional Outbox Pattern

1. `OrdersService.updateStatus()` opens a MongoDB transaction
2. Updates order status in the `orders` collection
3. Creates an `OutboxEvent` (status: `PENDING`) in the `outbox_events` collection
4. Commits the transaction atomically
5. `OutboxDispatcherService` polls every 2s for `PENDING` events
6. Locks event via `findOneAndUpdate` (sets `lockedAt`)
7. Publishes to RabbitMQ exchange (`orders.exchange`, routing key `order.<status>`)
8. Marks event as `PROCESSED`

Stuck events (locked > 5 min) are automatically recovered.

## Testing

```bash
# Unit tests
pnpm --filter @project-titan/orders test

# Integration + E2E tests (Testcontainers)
pnpm --filter @project-titan/orders test:integration
```
