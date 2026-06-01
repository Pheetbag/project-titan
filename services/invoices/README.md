# Invoices Service

Invoice PDF upload, RabbitMQ event consumption, and automated dispatch when both conditions are met.

## Overview

The Invoices Service handles invoice file uploads and listens for `order.shipped` events from the Orders Service. When both an invoice file exists and the order has shipped, it automatically marks the invoice as dispatched (`sent_timestamp`). This works regardless of which condition is satisfied first.

## Folder Structure

```
src/
├── invoices/
│   ├── schemas/
│   │   └── invoice.schema.ts       # Mongoose schema (unique on order_id)
│   ├── invoices.controller.ts      # REST endpoints + file upload
│   ├── invoices.service.ts         # Upload logic + dispatch check
│   ├── invoices.consumer.ts        # @EventPattern('order.shipped') handler
│   └── invoices.module.ts          # NestJS module
├── storage/
│   ├── storage.interface.ts        # StorageService abstract interface
│   ├── local-storage.adapter.ts    # Local filesystem (dev)
│   ├── cloud-storage.adapter.ts    # Cloud placeholder (prod)
│   └── storage.module.ts           # Environment-based DI factory
├── filters/
│   └── app-error.filter.ts         # Global exception filter
├── pipes/
│   └── zod-validation.pipe.ts      # Zod → ValidationError pipe
├── app.module.ts
└── main.ts                         # Hybrid app (HTTP + RMQ microservice)
```

## API Reference

Base URL: `http://localhost:3001`

### `POST /invoices/:orderId/upload`

Upload a PDF invoice for an order.

```bash
curl -X POST http://localhost:3001/invoices/683b.../upload \
  -F "file=@invoice.pdf"
```

**Constraints**:
- Only `application/pdf` files accepted
- One invoice per order (duplicates return `409 Conflict`)

**Response** `201 Created`:
```json
{
  "_id": "684a...",
  "order_id": "683b...",
  "file_uri": "uploads/invoice_683b....pdf",
  "order_shipped": false,
  "sent_timestamp": null,
  "createdAt": "2026-06-01T...",
  "updatedAt": "2026-06-01T..."
}
```

If the order was already shipped, `sent_timestamp` will be set immediately.

### `GET /invoices`

List invoices with optional filtering.

| Query Param | Description |
|-------------|-------------|
| `order_id` | Filter by order |

```bash
curl http://localhost:3001/invoices?order_id=683b...
```

### `GET /invoices/:id`

Get a single invoice by ID.

```bash
curl http://localhost:3001/invoices/684a...
```

**Error** `404`: Invoice not found.

## Dispatch Logic

An invoice is "dispatched" (sent to the customer) when `sent_timestamp` is set. This happens automatically when **both** conditions are true:

1. `order_shipped === true` (set by consuming `order.shipped` event)
2. `file_uri !== null` (set by PDF upload)

### Two Paths to Dispatch

**Path A — Invoice uploaded first, order ships later:**
```
1. POST /invoices/:orderId/upload → creates record with file_uri, sent_timestamp = null
2. order.shipped event arrives → sets order_shipped = true, detects file_uri exists → sets sent_timestamp
```

**Path B — Order ships first, invoice uploaded later:**
```
1. order.shipped event arrives → upserts record with order_shipped = true
2. POST /invoices/:orderId/upload → sets file_uri, detects order_shipped = true → sets sent_timestamp
```

### Idempotency

The dispatch check uses an atomic `findOneAndUpdate` with the condition `{ sent_timestamp: null }`. If `sent_timestamp` is already set, the update is a no-op — replayed events or duplicate uploads cannot overwrite it.

## Event Consumer

Listens on RabbitMQ queue `invoice.order.events.queue` bound to `orders.exchange` with routing key `order.shipped`.

**Payload**:
```json
{
  "order_id": "683b...",
  "previous_status": "Shipping in progress",
  "new_status": "Shipped",
  "timestamp": "2026-06-01T..."
}
```

**Behavior**:
- Upserts invoice record with `order_shipped: true`
- Checks dispatch condition atomically
- ACKs message on success
- NACKs (no requeue) on validation failures

## Storage Adapter

File storage uses an interface-based DI pattern:

| Environment | Adapter | Behavior |
|-------------|---------|----------|
| `development` | `LocalStorageAdapter` | Writes to `./uploads/` directory |
| `production` | `CloudStorageAdapter` | Placeholder (not yet implemented) |

The adapter is selected via `ConfigService` factory in `StorageModule`.

## Testing

```bash
# Unit tests
pnpm --filter @project-titan/invoices test

# Integration + E2E tests (Testcontainers)
pnpm --filter @project-titan/invoices test:integration
```
