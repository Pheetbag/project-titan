# Implementation Plan: Marketplace Order & Invoice Management

**Branch**: `001-order-invoice-marketplace` | **Date**: 2026-05-31 | **Spec**: `specs/001-order-invoice-marketplace/spec.md`

**Input**: Feature specification from `specs/001-order-invoice-marketplace/spec.md`

## Summary

Build two NestJS 11 microservices (Orders and Invoices) in a pnpm + Turborepo monorepo. The Orders Service manages the full order lifecycle with a strict state machine and publishes domain events via a Transactional Outbox pattern. The Invoices Service handles PDF uploads and automatically dispatches invoices when both conditions (order shipped + file present) are satisfied, using idempotent MongoDB upserts. Services communicate asynchronously via RabbitMQ. All persistence tests use Testcontainers with real MongoDB replica sets — database mocking is forbidden.

## Technical Context

**Language/Version**: TypeScript ≥5.9, Node.js ≥24

**Primary Dependencies**: NestJS 11, `@nestjs/mongoose`, `@nestjs/microservices` (Transport.RMQ), `nestjs-pino`, Zod (validation via `nestjs-zod` or custom pipe)

**Storage**: MongoDB ≥7 via `@nestjs/mongoose` with single-node replica set (`--replSet rs0`) for ACID transactions. Two databases: `orders_db`, `invoices_db`.

**Testing**: Vitest ≥4 (unit + integration), Supertest (E2E), Testcontainers (`@testcontainers/mongodb`, `@testcontainers/rabbitmq`)

**Target Platform**: Linux server (Docker Compose for local dev)

**Project Type**: Monorepo with two web-services + shared packages

**Performance Goals**: Order intake <1s, invoice dispatch <5s after both conditions met (SC-001, SC-004)

**Constraints**: Zero invalid state transitions allowed (SC-002), zero duplicate dispatches (SC-005), strict TDD Red-Green-Refactor

**Scale/Scope**: Two microservices, four shared packages, ~15 REST endpoints total, 5 user stories

## Constitution Check (Pre-Phase 0)

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Status | Notes |
|------|--------|-------|
| Framework — NestJS 11 only (no raw Express/Fastify) | ✅ | Both services use NestJS 11 exclusively |
| Database — MongoDB via `@nestjs/mongoose`, replica set `rs0` | ✅ | Replica set required for transactions; two isolated DBs |
| Messaging — `Transport.RMQ` / `@EventPattern` for all inter-service events | ✅ | Orders publishes via outbox → RabbitMQ; Invoices consumes via `@EventPattern` |
| Validation — Zod-based DTOs only (no `class-validator` / `class-transformer`) | ✅ | Will use `nestjs-zod` with `createZodDto` + global `ZodValidationPipe` |
| Type Safety — no `any` usage anywhere in service code | ✅ | Strict TS config; `unknown` with narrowing for dynamic shapes |
| Outbox Pattern — dual-write ops in MongoDB ACID transactions | ✅ | Order status change + outbox insert in single MongoDB transaction |
| Error Types — all errors extend `AppError` from `packages/errors` | ✅ | Custom error hierarchy mapping to HTTP status codes |
| Shared Code — `packages/` searched before creating any new utility | ✅ | Four existing packages: types, errors, logger, config |
| TDD Protocol — Red-Green-Refactor cycle executed and output logged | ✅ | Mandatory per constitution §III |
| Logging — Pino only, no `console.log` / `console.error` | ✅ | `nestjs-pino` in both services |
| Domain Boundaries — No auth, product catalog, PDF generation, or payment code | ✅ | Customer/product IDs are opaque strings; invoice file stored as binary blob |

## Project Structure

### Documentation (this feature)

```text
specs/001-order-invoice-marketplace/
├── plan.md              # This file
├── research.md          # Phase 0 output — technology decisions & research
├── data-model.md        # Phase 1 output — entity models & relationships
├── quickstart.md        # Phase 1 output — developer setup guide
├── contracts/           # Phase 1 output — API contracts
│   ├── orders-api.md
│   └── invoices-api.md
└── tasks.md             # Phase 2 output (/speckit.tasks command)
```

### Source Code (repository root)

```text
services/orders/
├── src/
│   ├── orders/
│   │   ├── orders.module.ts
│   │   ├── orders.service.ts
│   │   ├── orders.service.test.ts
│   │   ├── orders.service.integration.test.ts
│   │   ├── orders.controller.ts
│   │   ├── orders.controller.integration.test.ts
│   │   ├── schemas/
│   │   │   └── order.schema.ts
│   │   └── dto/
│   │       ├── create-order.dto.ts
│   │       └── update-order-status.dto.ts
│   ├── outbox/
│   │   ├── outbox.module.ts
│   │   ├── outbox.service.ts
│   │   ├── outbox.service.test.ts
│   │   ├── outbox.service.integration.test.ts
│   │   ├── outbox-dispatcher.service.ts
│   │   └── schemas/
│   │       └── outbox-event.schema.ts
│   ├── app.module.ts
│   └── main.ts
├── vitest.config.ts
├── vitest.integration.config.ts
├── tsconfig.json
└── package.json

services/invoices/
├── src/
│   ├── invoices/
│   │   ├── invoices.module.ts
│   │   ├── invoices.service.ts
│   │   ├── invoices.service.test.ts
│   │   ├── invoices.service.integration.test.ts
│   │   ├── invoices.controller.ts
│   │   ├── invoices.controller.integration.test.ts
│   │   ├── invoices.consumer.ts
│   │   ├── invoices.consumer.integration.test.ts
│   │   ├── schemas/
│   │   │   └── invoice.schema.ts
│   │   └── dto/
│   │       └── upload-invoice.dto.ts
│   ├── storage/
│   │   ├── storage.module.ts
│   │   ├── storage.interface.ts
│   │   ├── local-storage.adapter.ts
│   │   └── cloud-storage.adapter.ts
│   ├── app.module.ts
│   └── main.ts
├── vitest.config.ts
├── vitest.integration.config.ts
├── tsconfig.json
└── package.json

packages/
├── types/        # OrderStatus enum, Order interface, Invoice interface, domain events
├── errors/       # AppError base class, NotFoundError, ValidationError, ConflictError, InvalidTransitionError
├── logger/       # Pino-based NestJS logger module
└── config/       # NestJS config validation with Zod schemas
```

**Structure Decision**: Monorepo with two NestJS services under `services/` and four shared infrastructure packages under `packages/`. Domain logic is isolated per service; only generic infrastructure (types, errors, logging, config) is shared. This aligns with the Database-per-Service pattern and the Rule of Three from the constitution.

## Complexity Tracking

> No constitution violations identified. All gates pass.
