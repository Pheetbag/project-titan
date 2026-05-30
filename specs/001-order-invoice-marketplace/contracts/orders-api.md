# API Contract: Orders Service

**Base URL**: `http://localhost:3000`
**Service**: `@project-titan/orders`

---

## POST /orders

Create a new order.

### Request

**Content-Type**: `application/json`

```json
{
  "price": 149.99,
  "quantity": 2,
  "product_id": "prod_88321",
  "customer_id": "cust_4490",
  "seller_id": "sell_102"
}
```

**Validation (Zod schema)**:

| Field | Type | Constraint |
|-------|------|------------|
| `price` | `z.number()` | `.positive()` — unit price per item |
| `quantity` | `z.number()` | `.int().min(1)` |
| `product_id` | `z.string()` | `.min(1)` |
| `customer_id` | `z.string()` | `.min(1)` |
| `seller_id` | `z.string()` | `.min(1)` |

### Response — 201 Created

```json
{
  "id": "65df1a2b3c4d5e6f7a8b9c0d",
  "price": 149.99,
  "quantity": 2,
  "product_id": "prod_88321",
  "customer_id": "cust_4490",
  "seller_id": "sell_102",
  "status": "Created",
  "createdAt": "2026-05-31T10:00:00.000Z",
  "updatedAt": "2026-05-31T10:00:00.000Z"
}
```

### Error Responses

| Status | Condition | Body |
|--------|-----------|------|
| 400 | Validation failure (missing field, invalid type, price ≤ 0, quantity < 1) | `{ "error": "ValidationError", "message": "...", "details": [...] }` |

---

## GET /orders

List orders. Supports filtering by `seller_id`.

### Query Parameters

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `seller_id` | `string` | No | Filter orders by seller |

### Response — 200 OK

```json
[
  {
    "id": "65df1a2b3c4d5e6f7a8b9c0d",
    "price": 149.99,
    "quantity": 2,
    "product_id": "prod_88321",
    "customer_id": "cust_4490",
    "seller_id": "sell_102",
    "status": "Accepted",
    "createdAt": "2026-05-31T10:00:00.000Z",
    "updatedAt": "2026-05-31T11:00:00.000Z"
  }
]
```

---

## GET /orders/:id

Get a single order by ID.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | MongoDB ObjectId as hex string |

### Response — 200 OK

```json
{
  "id": "65df1a2b3c4d5e6f7a8b9c0d",
  "price": 149.99,
  "quantity": 2,
  "product_id": "prod_88321",
  "customer_id": "cust_4490",
  "seller_id": "sell_102",
  "status": "Accepted",
  "createdAt": "2026-05-31T10:00:00.000Z",
  "updatedAt": "2026-05-31T11:00:00.000Z"
}
```

### Error Responses

| Status | Condition | Body |
|--------|-----------|------|
| 404 | Order ID does not exist | `{ "error": "NotFoundError", "message": "Order not found" }` |

---

## PATCH /orders/:id

Update an order's status (state transition).

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | MongoDB ObjectId as hex string |

### Request

**Content-Type**: `application/json`

```json
{
  "status": "Accepted"
}
```

**Validation (Zod schema)**:

| Field | Type | Constraint |
|-------|------|------------|
| `status` | `z.nativeEnum(OrderStatus)` | Must be valid enum value |

### Response — 200 OK

```json
{
  "id": "65df1a2b3c4d5e6f7a8b9c0d",
  "price": 149.99,
  "quantity": 2,
  "product_id": "prod_88321",
  "customer_id": "cust_4490",
  "seller_id": "sell_102",
  "status": "Accepted",
  "createdAt": "2026-05-31T10:00:00.000Z",
  "updatedAt": "2026-05-31T11:00:00.000Z"
}
```

### Error Responses

| Status | Condition | Body |
|--------|-----------|------|
| 400 | Invalid `status` value (not in enum) | `{ "error": "ValidationError", "message": "..." }` |
| 404 | Order ID does not exist | `{ "error": "NotFoundError", "message": "Order not found" }` |
| 409 | Concurrent modification conflict (another request transitioned this order simultaneously) | `{ "error": "ConflictError", "message": "Order was modified concurrently, please retry" }` |
| 422 | Invalid state transition (e.g., Shipped → Created) | `{ "error": "InvalidTransitionError", "message": "Cannot transition from {current} to {target}" }` |

---

## Domain Event: OrderStatusChanged

Published to RabbitMQ on every successful state transition via the Transactional Outbox.

**Exchange**: `orders.exchange` (topic)
**Routing Key**: `order.shipped` (for Shipped transitions — only one consumed by Invoice Service)

### Event Payload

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
