# Project Titan — Copilot Instructions

## Architecture

Marketplace order & invoicing system built as two NestJS 11 microservices in a pnpm + Turborepo monorepo:

- **Orders Service** (`services/orders`, port 3000) — REST API for order CRUD, publishes domain events to RabbitMQ via a Transactional Outbox pattern.
- **Invoices Service** (`services/invoices`, port 3001) — REST API for invoice upload/listing, subscribes to RabbitMQ events. Marks an invoice as "sent" when both `order_shipped == true` and `file_uri != null`.

Shared packages under `packages/` (all scoped `@project-titan/*`):
- `types` — Domain interfaces and enums (`OrderStatus`, `Order`, `Invoice`)
- `errors` — Custom error classes
- `logger` — Pino-based logger
- `config` — NestJS config validation

Communication: REST for client requests, RabbitMQ (`@nestjs/microservices` Transport.RMQ + `@EventPattern`) for async inter-service events.

Database: MongoDB with replica set (required for multi-document transactions). Each service owns its own database (`orders_db`, `invoices_db`).

## Commands

```bash
# Install dependencies
pnpm install

# Run all tasks via Turborepo
pnpm turbo run build
pnpm turbo run test
pnpm turbo run lint
pnpm turbo run check-types

# Run a single service in dev mode
pnpm --filter @project-titan/orders dev
pnpm --filter @project-titan/invoices dev

# Run tests for a single package/service
pnpm --filter @project-titan/orders test
pnpm --filter @project-titan/invoices test

# Run a single test file
pnpm --filter @project-titan/orders exec vitest run src/path/to/file.test.ts

# Integration tests (uses Testcontainers — requires Docker)
pnpm --filter @project-titan/orders test:integration
pnpm --filter @project-titan/invoices test:integration

# Start infrastructure
docker compose up -d
```

## Testing Conventions

- **Unit tests**: `*.test.ts` — pure logic, no infra. Run via the default `vitest.config.ts`.
- **Integration tests**: `*.integration.test.ts` — use Testcontainers for real MongoDB (replica set) and RabbitMQ. Run via `vitest.integration.config.ts` (60s timeout).
- **E2E tests**: Supertest against the full NestJS app with real containers.
- Mocking the database is **forbidden**. Use Testcontainers for all persistence tests.
- TDD approach: write tests first. See `.agent-context/tdd-strategy.md` for acceptance criteria.

## Key Patterns

- **Transactional Outbox**: Order status changes atomically write to both `orders` and `outbox` collections in a single MongoDB transaction. A polling dispatcher publishes pending events to RabbitMQ.
- **Idempotent Upserts (Invoices)**: Uses `findOneAndUpdate` with `{ upsert: true }` keyed on `order_id`. Both file upload and event consumption are independent partial updates — whichever completes last triggers the "send" logic.
- **Storage Adapter**: Invoice file storage uses an interface with environment-based DI (local filesystem in dev, cloud in prod).

## Design Documents

Read these before implementing features:
- `.agent-context/system-design.md` — Full architecture, RabbitMQ topology, outbox dispatcher
- `.agent-context/database-design.md` — MongoDB schemas, indexes, collection design
- `.agent-context/tdd-strategy.md` — Test categories and acceptance criteria

## Code Style

- TypeScript strict mode, ES2022 target, CommonJS modules
- NestJS decorators with `emitDecoratorMetadata` and `experimentalDecorators`
- ESLint with `typescript-eslint` recommended rules
- Workspace packages export from `dist/` (build before consuming)
- Package manager: pnpm 11.5 (see `.node-version` for Node 24)

<!-- SPECKIT START -->
## Current Implementation Plan

Active plan: `specs/001-order-invoice-marketplace/plan.md`

Design artifacts:
- `specs/001-order-invoice-marketplace/research.md` — Technology decisions
- `specs/001-order-invoice-marketplace/data-model.md` — Entity models & state machines
- `specs/001-order-invoice-marketplace/contracts/orders-api.md` — Orders REST API contract
- `specs/001-order-invoice-marketplace/contracts/invoices-api.md` — Invoices REST API + event consumer contract
- `specs/001-order-invoice-marketplace/quickstart.md` — Developer setup guide
<!-- SPECKIT END -->
