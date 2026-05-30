# API Contract: Invoice Service

**Base URL**: `http://localhost:3001`
**Service**: `@project-titan/invoices`

---

## POST /invoices/:orderId/upload

Upload a PDF invoice for a specific order.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `orderId` | `string` | The order reference to attach the invoice to |

### Request

**Content-Type**: `multipart/form-data`

| Field | Type | Required | Constraint |
|-------|------|----------|------------|
| `file` | Binary | Yes | MIME type must be `application/pdf` |

### Response — 201 Created

```json
{
  "id": "77fa2b1c3d4e5f6a7b8c9d0e",
  "order_id": "65df1a2b3c4d5e6f7a8b9c0d",
  "file_uri": "uploads/invoice_65df1a2b3c4d5e6f7a8b9c0d.pdf",
  "order_shipped": false,
  "sent_timestamp": null,
  "createdAt": "2026-05-31T14:45:00.000Z",
  "updatedAt": "2026-05-31T14:45:00.000Z"
}
```

### Response — 201 Created (with immediate dispatch)

If the order is already in `Shipped` state when the invoice is uploaded, dispatch occurs immediately:

```json
{
  "id": "77fa2b1c3d4e5f6a7b8c9d0e",
  "order_id": "65df1a2b3c4d5e6f7a8b9c0d",
  "file_uri": "uploads/invoice_65df1a2b3c4d5e6f7a8b9c0d.pdf",
  "order_shipped": true,
  "sent_timestamp": "2026-05-31T15:00:00.000Z",
  "createdAt": "2026-05-31T14:45:00.000Z",
  "updatedAt": "2026-05-31T15:00:00.000Z"
}
```

### Error Responses

| Status | Condition | Body |
|--------|-----------|------|
| 400 | No file provided or file is not PDF | `{ "error": "ValidationError", "message": "File must be a PDF document" }` |
| 409 | Invoice already exists for this order | `{ "error": "ConflictError", "message": "Invoice already exists for order {orderId}" }` |

---

## GET /invoices

List all invoices.

### Query Parameters

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `order_id` | `string` | No | Filter by order reference |

### Response — 200 OK

```json
[
  {
    "id": "77fa2b1c3d4e5f6a7b8c9d0e",
    "order_id": "65df1a2b3c4d5e6f7a8b9c0d",
    "file_uri": "uploads/invoice_65df1a2b3c4d5e6f7a8b9c0d.pdf",
    "order_shipped": true,
    "sent_timestamp": "2026-05-31T15:00:00.000Z",
    "createdAt": "2026-05-31T14:45:00.000Z",
    "updatedAt": "2026-05-31T15:00:00.000Z"
  }
]
```

---

## GET /invoices/:id

Get a single invoice by ID.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | MongoDB ObjectId as hex string (invoice ID) |

### Response — 200 OK

```json
{
  "id": "77fa2b1c3d4e5f6a7b8c9d0e",
  "order_id": "65df1a2b3c4d5e6f7a8b9c0d",
  "file_uri": "uploads/invoice_65df1a2b3c4d5e6f7a8b9c0d.pdf",
  "order_shipped": true,
  "sent_timestamp": "2026-05-31T15:00:00.000Z",
  "createdAt": "2026-05-31T14:45:00.000Z",
  "updatedAt": "2026-05-31T15:00:00.000Z"
}
```

### Error Responses

| Status | Condition | Body |
|--------|-----------|------|
| 404 | Invoice ID does not exist | `{ "error": "NotFoundError", "message": "Invoice not found" }` |

---

## Event Consumer: order.shipped

The Invoice Service subscribes to the `order.shipped` routing key on `orders.exchange` via the `invoice.order.events.queue`.

### Consumed Event Pattern

```typescript
@EventPattern('order.shipped')
```

### Expected Payload

```json
{
  "order_id": "65df1a2b3c4d5e6f7a8b9c0d",
  "previous_status": "Shipping in progress",
  "new_status": "Shipped",
  "customer_id": "cust_4490",
  "seller_id": "sell_102",
  "timestamp": "2026-05-31T14:30:00.000Z"
}
```

### Behavior

1. Upsert invoice document with `{ order_shipped: true }` keyed on `order_id`
2. Check dispatch condition: if `order_shipped === true` AND `file_uri != null` AND `sent_timestamp === null`
3. If condition met → atomically set `sent_timestamp = new Date()`
4. ACK the message on success
5. NACK (no requeue) on malformed/unprocessable messages → routes to DLQ

### Dead Letter Queue

**DLX**: `invoice.dlx`
**DLQ**: `invoice.order.events.dlq`

Messages are routed to the DLQ when:
- Payload validation fails (missing `order_id`, invalid structure)
- Unrecoverable processing errors after exhausting retries
