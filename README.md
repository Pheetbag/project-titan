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

| Service | Description | Docs |
|---------|-------------|------|
| [Orders](./services/orders/) | Order CRUD, state machine, transactional outbox | [README](./services/orders/README.md) |
| [Invoices](./services/invoices/) | Invoice upload, event consumer, auto-dispatch | [README](./services/invoices/README.md) |

## Prerequisites

| Tool | Version |
|------|---------|
| Node.js | ≥ 24 (see `.node-version`) |
| pnpm | ≥ 11.5 |
| Docker & Docker Compose | Latest |

```bash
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
cp services/orders/.env.example services/orders/.env
cp services/invoices/.env.example services/invoices/.env

# 5. Run services in dev mode
pnpm turbo run dev
```

## Infrastructure

```bash
docker compose up -d mongodb rabbitmq
docker compose ps   # verify healthy
```

| Service | Port | Credentials |
|---------|------|-------------|
| MongoDB | 27017 | `root` / `password` |
| RabbitMQ AMQP | 5672 | `guest` / `guest` |
| RabbitMQ Management UI | 15672 | `guest` / `guest` |

MongoDB runs as a single-node replica set (`rs0`) — required for multi-document transactions.

## Commands

### Development

```bash
# Both services (hot-reload)
pnpm turbo run dev

# Individual service
pnpm --filter @project-titan/orders dev      # http://localhost:3000
pnpm --filter @project-titan/invoices dev    # http://localhost:3001
```

### Build

```bash
pnpm turbo run build
```

### Testing

```bash
# Unit tests (no infra required)
pnpm turbo run test

# Integration tests and E2E (uses Testcontainers — requires Docker)
pnpm turbo run test:integration

# Single service
pnpm --filter @project-titan/orders test
pnpm --filter @project-titan/invoices test:integration

# Single file
pnpm --filter @project-titan/orders exec vitest run src/orders/orders.state-machine.test.ts
```

### Linting & Type Checking

```bash
pnpm turbo run lint
pnpm turbo run check-types
```

### Run All Checks

```bash
pnpm turbo run build lint check-types test
```

### Production (Docker Compose)

```bash
docker compose up -d
```

## Environment Variables

Environment variables are setup per-service

| Variable | Description | Default                             |
|----------|-------------|-------------------------------------|
| `MONGODB_URI` | MongoDB connection string | See `.env.example`                  |
| `RABBITMQ_URI` | RabbitMQ connection string | `amqp://guest:guest@localhost:5672` |
| `NODE_ENV` | Environment (`development` / `production`) | `development`                       |
| `PORT` | Orders service port | `3000` / `3001`                      |

## Shared Packages

| Package | Purpose |
|---------|---------|
| `@project-titan/types` | Domain interfaces & enums (`OrderStatus`, `Order`, `Invoice`) |
| `@project-titan/errors` | `AppError` hierarchy mapped to HTTP status codes |
| `@project-titan/logger` | Pino-based NestJS logger module |
| `@project-titan/config` | NestJS config with Zod environment validation |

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
