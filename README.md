# Project Titan — Marketplace Order & Invoice Management

A microservices system for marketplace order lifecycle management and automated invoice dispatch, built with **NestJS 11**, **MongoDB**, and **RabbitMQ** in a **pnpm + Turborepo** monorepo.

## Architecture

```
┌─────────────────┐         RabbitMQ          ┌──────────────────┐
│  Orders Service │ ──── order.shipped ────►  │ Invoices Service │
│   (port 3000)   │    (Transactional Outbox)  │   (port 3001)    │
└────────┬────────┘                            └────────┬─────────┘
         │                                              │
         ▼                                              ▼
    MongoDB (orders_db)                          MongoDB (invoices_db)
```

- **Orders Service** — REST API for order CRUD + state machine transitions. Publishes domain events via a Transactional Outbox pattern.
- **Invoices Service** — REST API for invoice PDF upload. Subscribes to `order.shipped` events. Automatically dispatches invoices when both conditions are met (order shipped + file uploaded).

## Prerequisites

| Tool | Version |
|------|---------|
| Node.js | ≥ 24 (see `.node-version`) |
| pnpm | ≥ 11.5 |
| Docker & Docker Compose | Latest |

```bash
# Enable corepack for pnpm
corepack enable && corepack prepare pnpm@latest --activate
```

## Quick Setup

```bash
# 1. Install dependencies
pnpm install

# 2. Build all packages
pnpm turbo run build

# 3. Start infrastructure (MongoDB + RabbitMQ)
docker compose up -d mongodb rabbitmq

# 4. Copy environment variables
cp .env.example .env

# 5. Run services in dev mode
pnpm turbo run dev
```

The Orders Service will be available at `http://localhost:3000` and the Invoices Service at `http://localhost:3001`.

## Project Structure

```
project-titan/
├── services/
│   ├── orders/            # Order lifecycle + outbox dispatcher
│   │   └── src/
│   │       ├── orders/    # CRUD, state machine, controller
│   │       ├── outbox/    # Transactional outbox + RMQ dispatcher
│   │       ├── filters/   # Global error filter
│   │       └── pipes/     # Zod validation pipe
│   └── invoices/          # Invoice upload + event consumer
│       └── src/
│           ├── invoices/  # Upload, consumer, dispatch logic
│           ├── storage/   # Storage adapter (local/cloud)
│           ├── filters/   # Global error filter
│           └── pipes/     # Zod validation pipe
├── packages/
│   ├── types/             # Shared interfaces & enums
│   ├── errors/            # AppError hierarchy (400, 404, 409, 422)
│   ├── logger/            # Pino-based NestJS logger module
│   └── config/            # NestJS config with Zod validation
├── docker-compose.yml     # MongoDB (replica set) + RabbitMQ
├── turbo.json             # Turborepo pipeline
└── pnpm-workspace.yaml    # Workspace definition
```

## Infrastructure

```bash
# Start all infra
docker compose up -d mongodb rabbitmq

# Verify healthy
docker compose ps
```

| Service | Port | Credentials |
|---------|------|-------------|
| MongoDB | 27017 | `root` / `password` |
| RabbitMQ AMQP | 5672 | `guest` / `guest` |
| RabbitMQ Management UI | 15672 | `guest` / `guest` |

MongoDB runs as a single-node replica set (`rs0`) — required for multi-document transactions.

## Running the Services

### Development (hot-reload)

```bash
# Both services
pnpm turbo run dev

# Individual service
pnpm --filter @project-titan/orders dev      # http://localhost:3000
pnpm --filter @project-titan/invoices dev    # http://localhost:3001
```

### Production (Docker Compose)

```bash
docker compose up -d
```

This builds and starts both services alongside MongoDB and RabbitMQ.

## Testing

### Unit Tests (no infrastructure required)

```bash
# All packages and services
pnpm turbo run test

# Single service
pnpm --filter @project-titan/orders test
pnpm --filter @project-titan/invoices test

# Single file
pnpm --filter @project-titan/orders exec vitest run src/orders/orders.state-machine.test.ts
```

### Integration Tests (requires Docker — uses Testcontainers)

```bash
# All services
pnpm turbo run test:integration

# Single service
pnpm --filter @project-titan/orders test:integration
pnpm --filter @project-titan/invoices test:integration
```

Integration tests spin up real MongoDB (replica set) and RabbitMQ containers via [Testcontainers](https://testcontainers.com/). No manual infra setup needed.

### Linting & Type Checking

```bash
pnpm turbo run lint
pnpm turbo run check-types
```

### Run Everything

```bash
pnpm turbo run build lint check-types test
```

## API Reference

### Orders Service (`http://localhost:3000`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/orders` | Create a new order |
| `GET` | `/orders` | List orders (optional `?seller_id=` filter) |
| `GET` | `/orders/:id` | Get order by ID |
| `PATCH` | `/orders/:id` | Update order status |

#### Create Order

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

#### Update Order Status

Valid transitions: `Created → Accepted → Shipping in progress → Shipped` or `Created/Accepted → Rejected`

```bash
curl -X PATCH http://localhost:3000/orders/<ORDER_ID> \
  -H "Content-Type: application/json" \
  -d '{"status": "Accepted"}'
```

### Invoices Service (`http://localhost:3001`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/invoices/:orderId/upload` | Upload PDF invoice |
| `GET` | `/invoices` | List invoices (optional `?order_id=` filter) |
| `GET` | `/invoices/:id` | Get invoice by ID |

#### Upload Invoice

```bash
curl -X POST http://localhost:3001/invoices/<ORDER_ID>/upload \
  -F "file=@invoice.pdf"
```

## Key Design Patterns

### Transactional Outbox

Order status changes atomically write to both the `orders` and `outbox_events` collections within a single MongoDB transaction. A polling dispatcher (2s interval) publishes pending events to RabbitMQ and marks them as processed.

### Idempotent Invoice Dispatch

The invoice document uses `order_id` as a unique key. Both the event consumer and file upload perform independent partial updates via `findOneAndUpdate`. Whichever completes last triggers dispatch by atomically setting `sent_timestamp` (only when `order_shipped === true`, `file_uri !== null`, and `sent_timestamp === null`).

### State Machine

A pure function (`validateTransition`) enforces the order state machine. Terminal states (`Shipped`, `Rejected`) cannot transition further.

```
Created → Accepted → Shipping in progress → Shipped
Created → Rejected
Accepted → Rejected
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `MONGODB_URI` | MongoDB connection string | `mongodb://root:password@localhost:27017/orders_db?authSource=admin&replicaSet=rs0` |
| `RABBITMQ_URI` | RabbitMQ connection string | `amqp://guest:guest@localhost:5672` |
| `NODE_ENV` | Environment (`development` / `production`) | `development` |
| `ORDERS_PORT` | Orders service port | `3000` |
| `INVOICES_PORT` | Invoices service port | `3001` |

## Tech Stack

- **Runtime**: Node.js 24
- **Framework**: NestJS 11
- **Database**: MongoDB 7 (replica set)
- **Messaging**: RabbitMQ 3
- **Validation**: Zod
- **Logging**: Pino (via nestjs-pino)
- **Testing**: Vitest + Supertest + Testcontainers
- **Monorepo**: pnpm workspaces + Turborepo
- **Language**: TypeScript (strict mode)
