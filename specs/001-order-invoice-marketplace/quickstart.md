# Quickstart: Marketplace Order & Invoice System

**Feature Branch**: `001-order-invoice-marketplace`

## Prerequisites

- **Node.js** ≥ 24 (see `.node-version`)
- **pnpm** ≥ 11.5 (`corepack enable && corepack prepare pnpm@latest --activate`)
- **Docker** & **Docker Compose** (for MongoDB, RabbitMQ, and integration tests)

## Initial Setup

```bash
# Clone and switch to feature branch
git checkout 001-order-invoice-marketplace

# Install all dependencies (workspace-wide)
pnpm install

# Build shared packages first (required before services can import them)
pnpm turbo run build
```

## Infrastructure

```bash
# Start MongoDB (replica set) + RabbitMQ
docker compose up -d

# Verify services are healthy
docker compose ps
```

**Docker Compose provides:**
| Service | Port | Description |
|---------|------|-------------|
| MongoDB | 27017 | Single-node replica set (`rs0`) |
| RabbitMQ | 5672 / 15672 | AMQP + Management UI |

## Development

```bash
# Run both services in dev mode (with hot reload)
pnpm turbo run dev

# Or run individually
pnpm --filter @project-titan/orders dev     # http://localhost:3000
pnpm --filter @project-titan/invoices dev   # http://localhost:3001
```

## Testing

### Unit Tests (fast, no infra required)

```bash
# All unit tests
pnpm turbo run test

# Single service
pnpm --filter @project-titan/orders test
pnpm --filter @project-titan/invoices test

# Single file
pnpm --filter @project-titan/orders exec vitest run src/orders/orders.service.test.ts
```

### Integration Tests (requires Docker)

```bash
# All integration tests (uses Testcontainers — spins up its own containers)
pnpm turbo run test:integration

# Single service
pnpm --filter @project-titan/orders test:integration
pnpm --filter @project-titan/invoices test:integration
```

### Linting & Type Checking

```bash
pnpm turbo run lint
pnpm turbo run check-types
```

## Smoke Test (manual verification)

Once services are running:

```bash
# 1. Create an order
curl -X POST http://localhost:3000/orders \
  -H "Content-Type: application/json" \
  -d '{
    "price": 29.99,
    "quantity": 1,
    "product_id": "prod_001",
    "customer_id": "cust_001",
    "seller_id": "sell_001"
  }'
# Note the returned order ID

# 2. Accept the order
curl -X PATCH http://localhost:3000/orders/<ORDER_ID> \
  -H "Content-Type: application/json" \
  -d '{"status": "Accepted"}'

# 3. Upload an invoice (while order is not yet shipped)
curl -X POST http://localhost:3001/invoices/<ORDER_ID>/upload \
  -F "file=@sample-invoice.pdf"

# 4. Progress to Shipped
curl -X PATCH http://localhost:3000/orders/<ORDER_ID> \
  -H "Content-Type: application/json" \
  -d '{"status": "Shipping in progress"}'

curl -X PATCH http://localhost:3000/orders/<ORDER_ID> \
  -H "Content-Type: application/json" \
  -d '{"status": "Shipped"}'

# 5. Verify invoice was automatically dispatched
curl http://localhost:3001/invoices?order_id=<ORDER_ID>
# Should show sent_timestamp is now populated
```

## Project Structure

```
project-titan/
├── services/
│   ├── orders/          # Order lifecycle management + outbox dispatcher
│   └── invoices/        # Invoice upload + event consumer + dispatch logic
├── packages/
│   ├── types/           # Shared event contracts (OrderStatusChangedEvent)
│   ├── errors/          # AppError base class + HTTP-mapped subclasses
│   ├── logger/          # Pino-based NestJS logger module
│   └── config/          # NestJS config validation with Zod
├── docker-compose.yml   # MongoDB (RS) + RabbitMQ
├── turbo.json           # Turborepo pipeline config
└── pnpm-workspace.yaml  # Workspace definition
```

## Environment Configuration

Each service loads its own `.env` file from its directory (the default NestJS ConfigModule behavior):

```
services/orders/.env       # MONGODB_URI, RABBITMQ_URI, PORT, NODE_ENV
services/invoices/.env     # MONGODB_URI, RABBITMQ_URI, PORT, NODE_ENV
```

Copy the `.env.example` in each service directory to `.env` for first-time setup.
Each service connects to its **own database** (database-per-service pattern):
- Orders → `orders_db`
- Invoices → `invoices_db`

In production, these may be entirely separate MongoDB instances — the URI is fully configurable per environment.

## MongoDB Schema Management

This project does **not** use a migration tool. This is intentional and standard for MongoDB:

1. **Mongoose Schemas** define document structure at the application level. MongoDB is schema-flexible — no DDL migrations are needed.
2. **Indexes** are created automatically at application startup via Mongoose's `autoIndex` feature (enabled by default in development). In production, disable `autoIndex` and create indexes during deployment via a one-time setup script.
3. **Schema Evolution** is handled additively — new fields get default values, removed fields are simply ignored by queries. No downtime migration required.
4. **Collection creation** is automatic in MongoDB — collections are created on first write.

For the initial setup, simply start the services after `docker compose up -d` — collections and indexes are created automatically.

## Key Design Decisions

1. **Transactional Outbox** — Order status changes + outbox event creation happen in a single MongoDB ACID transaction. A polling dispatcher publishes to RabbitMQ.
2. **Idempotent Upserts** — Invoice document uses `order_id` as unique key. Both event consumption and file upload are independent partial updates.
3. **Storage Adapter** — `StorageService` interface with environment-based DI (local filesystem in dev).
4. **Zod Validation** — All DTOs use Zod schemas (no class-validator).
5. **Strict State Machine** — Pure function validates transitions; invalid ones return 422.
