# Research: Marketplace Order & Invoice Management

**Feature Branch**: `001-order-invoice-marketplace`
**Date**: 2026-05-31

## Research Tasks

All NEEDS CLARIFICATION items from Technical Context have been resolved through analysis of the existing design documents (`.agent-context/system-design.md`, `.agent-context/database-design.md`, `.agent-context/tdd-strategy.md`) and the project constitution.

---

## 1. Zod Validation Integration with NestJS 11

**Decision**: Use `nestjs-zod` with `createZodDto` and a global `ZodValidationPipe`.

**Rationale**: The constitution explicitly mandates Zod-based validation and forbids `class-validator`/`class-transformer`. `nestjs-zod` provides the tightest integration with NestJS's pipe system while maintaining type inference from Zod schemas. If `nestjs-zod` doesn't support NestJS 11 at the time of implementation, fall back to raw Zod schemas with a custom NestJS `PipeTransform` that calls `schema.parse()`.

**Alternatives considered**:
- `class-validator` + `class-transformer` — Forbidden by constitution §IV
- Raw Zod without NestJS integration — Viable fallback but loses automatic Swagger/OpenAPI generation
- `@anatine/zod-nestjs` — Third-party with uncertain maintenance; `nestjs-zod` is better maintained

---

## 2. Transactional Outbox Implementation Strategy

**Decision**: Implement outbox as a NestJS module (`OutboxModule`) with two components: `OutboxService` (writes events within caller's transaction) and `OutboxDispatcherService` (polls and publishes via `@nestjs/schedule`).

**Rationale**: The system-design document specifies `findOneAndUpdate` with atomic locking for the polling dispatcher. Using `@nestjs/schedule` with a `@Interval()` decorator provides a clean NestJS-native polling loop without external cron. The recovery sweep for stuck messages (locked > 5 minutes) is built directly into the primary polling query using `$or`.

**Alternatives considered**:
- Change Data Capture (CDC) via MongoDB Change Streams — More complex setup, harder to test with Testcontainers, unclear replica set latency guarantees in test env
- Direct publish from service + compensating saga — Violates constitution §IV (Transactional Outbox is mandatory)
- External dispatcher process — Over-engineering for this scope; in-process polling is sufficient

---

## 3. Testcontainers Setup for MongoDB Replica Set

**Decision**: Use `@testcontainers/mongodb` with a single-node replica set configuration. Global setup boots containers once; teardown truncates collections between test blocks.

**Rationale**: The TDD strategy document mandates real infrastructure via Testcontainers. MongoDB transactions require a replica set — a standalone node will throw `IllegalOperation`. A single-node replica set (`rs.initiate()` with one member) provides full transaction support with minimal resource usage.

**Alternatives considered**:
- `mongodb-memory-server` — Does not reliably support replica sets in all environments; Testcontainers is more deterministic
- Multi-node replica set — Unnecessary for testing; single node is sufficient for transaction semantics
- Mocking Mongoose — Explicitly forbidden by constitution §III and TDD strategy

---

## 4. RabbitMQ Topology Bootstrap

**Decision**: Define topology declaratively via `@nestjs/microservices` configuration. The Orders Service dispatcher publishes to `orders.exchange` (topic) with routing key `order.shipped`. The Invoice Service binds `invoice.order.events.queue` to that exchange, with dead-letter routing to `invoice.dlx` → `invoice.order.events.dlq`.

**Rationale**: The system-design document specifies the exact exchange/queue/DLX topology. NestJS microservices transport handles connection management and reconnection. The DLQ pattern ensures poison messages are isolated without blocking the main queue.

**Alternatives considered**:
- Fanout exchange — Less precise; topic exchange allows future routing key expansion (e.g., `order.accepted`, `order.rejected`)
- Manual `amqplib` usage — Bypasses NestJS microservices abstraction; harder to test and configure
- No DLQ — Unprocessable messages would block the queue indefinitely

---

## 5. Storage Adapter Pattern for Invoice Files

**Decision**: Define a `StorageService` interface with `save(file: Buffer, filename: string): Promise<string>` returning a `file_uri`. Inject via NestJS DI with `useFactory` switching on `NODE_ENV`: `LocalStorageAdapter` for development (writes to `./uploads/`), `CloudStorageAdapter` placeholder for production.

**Rationale**: The system-design document specifies environment-based DI for storage adapters. The interface is minimal — only `save` and optionally `get` are needed. Local storage simplifies development and testing; the cloud adapter is a placeholder that satisfies the architectural requirement without introducing GCP dependencies in this release.

**Alternatives considered**:
- Always use local filesystem — Doesn't satisfy the architecture requirement for adapter abstraction
- Multer disk storage only — Couples storage to the HTTP layer; the adapter pattern allows reuse from event handlers
- S3/GCS SDK in dev — Unnecessary complexity; local filesystem is sufficient for development

---

## 6. Order State Machine Implementation

**Decision**: Implement the state machine as a pure function `validateTransition(current: OrderStatus, target: OrderStatus): boolean` in the Orders domain layer. The valid transitions map is a `Record<OrderStatus, OrderStatus[]>`. The service layer calls this before executing any status update.

**Rationale**: A pure function is trivially unit-testable (constitution §III mandates unit tests for state machines). The state machine has exactly 5 valid transitions — a simple lookup map is more maintainable than a state machine library for this scope.

**Alternatives considered**:
- XState or similar state machine library — Over-engineering for 5 transitions; adds a dependency for minimal benefit
- Database-level constraints — MongoDB doesn't support check constraints on enum transitions; must be application-level
- Middleware/guard pattern — Couples validation to the HTTP layer; the domain function is reusable and testable

---

## 7. Invoice Idempotent Upsert Strategy

**Decision**: Use `findOneAndUpdate` with `{ upsert: true }` keyed on `order_id`. Two independent update paths:
1. Event handler: `{ $set: { order_shipped: true }, $setOnInsert: { order_id, createdAt } }`
2. File upload: `{ $set: { file_uri }, $setOnInsert: { order_id, createdAt } }`

After each upsert, check the returned document: if both `order_shipped === true` AND `file_uri != null` AND `sent_timestamp === null`, atomically set `sent_timestamp`.

**Rationale**: The database-design document specifies this exact pattern. Using `order_id` as the unique key guarantees exactly one invoice document per order. The "last writer triggers dispatch" pattern naturally handles out-of-order events without coordination.

**Alternatives considered**:
- Two-phase check (read then write) — Race condition between read and write; not atomic
- Saga/orchestrator — Over-engineering; the upsert pattern achieves the same with a single atomic operation
- Separate "pending" and "complete" collections — Adds unnecessary complexity; single collection with nullable fields is simpler

---

## 8. Error Handling Strategy

**Decision**: Define an `AppError` base class in `packages/errors` with subclasses: `ValidationError` (400), `NotFoundError` (404), `ConflictError` (409), `InvalidTransitionError` (422). A global NestJS `ExceptionFilter` maps `AppError` instances to structured HTTP responses.

**Rationale**: Constitution §IV mandates all errors extend `AppError` and map to deterministic HTTP status codes. A global filter ensures consistent error response format across both services without per-controller error handling.

**Alternatives considered**:
- NestJS built-in `HttpException` hierarchy — Doesn't satisfy the constitution requirement for `AppError` base class
- Per-controller try/catch — Duplicates error mapping logic; a global filter is DRY
- Error codes as strings — Less type-safe than a class hierarchy; harder to test exhaustively
