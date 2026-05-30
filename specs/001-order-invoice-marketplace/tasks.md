# Tasks: Marketplace Order & Invoice Management

**Input**: Design documents from `specs/001-order-invoice-marketplace/`

**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/ ✅

**Tests**: Included — TDD is mandated by the project constitution (strict Red-Green-Refactor).

**Organization**: Tasks grouped by user story. Each story is independently testable after the Foundational phase completes.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- **Orders Service**: `services/orders/src/`
- **Invoices Service**: `services/invoices/src/`
- **Shared packages**: `packages/types/src/`, `packages/errors/src/`, `packages/logger/src/`, `packages/config/src/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Monorepo scaffolding, dependency installation, and project skeleton

- [ ] T001 Initialize pnpm workspace with `pnpm-workspace.yaml` defining `services/*` and `packages/*` workspaces at project root
- [ ] T002 Configure root `package.json` with Turborepo dev dependency, workspace scripts (`build`, `test`, `lint`, `check-types`, `test:integration`), and `packageManager` field
- [ ] T003 Configure `turbo.json` with task pipeline: `build` (dependsOn `^build`), `test`, `test:integration`, `lint`, `check-types` (dependsOn `^check-types`), `dev` (persistent, no cache)
- [ ] T004 Create `tsconfig.base.json` at root with `strict: true`, `target: ES2022`, `module: commonjs`, `emitDecoratorMetadata: true`, `experimentalDecorators: true`
- [ ] T005 [P] Create root `eslint.config.mjs` with `@eslint/js` recommended + `typescript-eslint` recommended, ignoring `dist/` and `node_modules/`
- [ ] T006 [P] Create root `vitest.config.ts` with shared defaults: `globals: true`, `environment: 'node'`
- [ ] T007 [P] Create `docker-compose.yml` with MongoDB (single-node replica set `rs0`, healthcheck), RabbitMQ (management plugin, healthcheck), Orders Service, and Invoices Service containers with `depends_on` conditions
- [ ] T008 [P] Create `.env.example` with `MONGODB_URI`, `RABBITMQ_URL`, `NODE_ENV`, `ORDERS_PORT`, `INVOICES_PORT` variables

**Checkpoint**: Monorepo structure exists, `pnpm install` succeeds, Turborepo resolves tasks

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared packages and base service scaffolding that ALL user stories depend on

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

### Shared Packages

- [ ] T009 [P] Implement `packages/types/src/index.ts` with `OrderStatus` enum (Created, Accepted, Rejected, ShippingInProgress, Shipped), `Order` interface, `Invoice` interface, `OrderStatusChangedEvent` interface, and `OutboxStatus` enum (PENDING, PROCESSING, PROCESSED)
- [ ] T010 [P] Implement `packages/types/package.json` and `packages/types/tsconfig.json` extending root tsconfig, with build script compiling to `dist/`
- [ ] T011 [P] Implement `packages/errors/src/index.ts` with `AppError` base class (code, message, statusCode), `ValidationError` (400), `NotFoundError` (404), `ConflictError` (409), `InvalidTransitionError` (422)
- [ ] T012 [P] Implement `packages/errors/src/index.test.ts` — unit tests verifying each error class extends `AppError`, carries correct status code, and serializes to expected JSON
- [ ] T013 [P] Implement `packages/errors/package.json` and `packages/errors/tsconfig.json` extending root tsconfig
- [ ] T014 [P] Implement `packages/logger/src/index.ts` exporting a NestJS dynamic module wrapping `nestjs-pino` with `pino-http`, configured for JSON output with request-id correlation
- [ ] T015 [P] Implement `packages/logger/package.json` and `packages/logger/tsconfig.json` extending root tsconfig
- [ ] T016 [P] Implement `packages/config/src/index.ts` exporting a NestJS `ConfigModule` factory with Zod-based environment validation schemas (MONGODB_URI, RABBITMQ_URL, PORT)
- [ ] T017 [P] Implement `packages/config/src/index.test.ts` — unit tests verifying config validation accepts valid env vars and rejects invalid/missing ones
- [ ] T018 [P] Implement `packages/config/package.json` and `packages/config/tsconfig.json` extending root tsconfig

### Orders Service Scaffold

- [ ] T019 Scaffold `services/orders/package.json` with NestJS 11, `@nestjs/mongoose`, `@nestjs/microservices`, `@nestjs/schedule`, `nestjs-pino`, `nestjs-zod`, `zod`, `amqplib`, and dev deps (`vitest`, `supertest`, `@testcontainers/mongodb`, `@testcontainers/rabbitmq`)
- [ ] T020 Create `services/orders/tsconfig.json` extending root tsconfig with `paths` for `@project-titan/*` packages
- [ ] T021 [P] Create `services/orders/vitest.config.ts` for unit tests (exclude `*.integration.test.ts`)
- [ ] T022 [P] Create `services/orders/vitest.integration.config.ts` for integration tests (include only `*.integration.test.ts`, 60s timeout)
- [ ] T023 Implement `services/orders/src/main.ts` bootstrapping NestJS app on configurable port with Pino logger
- [ ] T024 Implement `services/orders/src/app.module.ts` importing `ConfigModule`, `LoggerModule`, `MongooseModule.forRootAsync` (orders_db), `OrdersModule`, `OutboxModule`

### Invoices Service Scaffold

- [ ] T025 Scaffold `services/invoices/package.json` with NestJS 11, `@nestjs/mongoose`, `@nestjs/microservices`, `nestjs-pino`, `nestjs-zod`, `zod`, `multer`, `@types/multer`, and dev deps (`vitest`, `supertest`, `@testcontainers/mongodb`, `@testcontainers/rabbitmq`)
- [ ] T026 Create `services/invoices/tsconfig.json` extending root tsconfig with `paths` for `@project-titan/*` packages
- [ ] T027 [P] Create `services/invoices/vitest.config.ts` for unit tests (exclude `*.integration.test.ts`)
- [ ] T028 [P] Create `services/invoices/vitest.integration.config.ts` for integration tests (include only `*.integration.test.ts`, 60s timeout)
- [ ] T029 Implement `services/invoices/src/main.ts` bootstrapping NestJS hybrid app (HTTP + RMQ microservice) on configurable port with Pino logger
- [ ] T030 Implement `services/invoices/src/app.module.ts` importing `ConfigModule`, `LoggerModule`, `MongooseModule.forRootAsync` (invoices_db), `InvoicesModule`, `StorageModule`

### Shared Test Infrastructure

- [ ] T031 [P] Create `services/orders/test/setup-testcontainers.ts` with global Testcontainers setup: MongoDB replica set + RabbitMQ, exporting connection URIs, implementing collection truncation helper
- [ ] T032 [P] Create `services/invoices/test/setup-testcontainers.ts` with global Testcontainers setup: MongoDB replica set + RabbitMQ, exporting connection URIs, implementing collection truncation helper

### Global Error Handling

- [ ] T033 [P] Implement global `AppErrorFilter` (NestJS ExceptionFilter) in `services/orders/src/filters/app-error.filter.ts` mapping `AppError` subclasses to structured HTTP responses
- [ ] T034 [P] Implement global `AppErrorFilter` (NestJS ExceptionFilter) in `services/invoices/src/filters/app-error.filter.ts` mapping `AppError` subclasses to structured HTTP responses

### Zod Validation Pipe

- [ ] T035 [P] Implement global `ZodValidationPipe` in `services/orders/src/pipes/zod-validation.pipe.ts` using `nestjs-zod` or custom Zod pipe that throws `ValidationError` from `packages/errors`
- [ ] T036 [P] Implement global `ZodValidationPipe` in `services/invoices/src/pipes/zod-validation.pipe.ts` using `nestjs-zod` or custom Zod pipe that throws `ValidationError` from `packages/errors`

**Checkpoint**: `pnpm turbo run build` passes. Both services bootstrap (fail gracefully without MongoDB). Shared packages compile and export correctly.

---

## Phase 3: User Story 1 — Order Intake (Priority: P1) 🎯 MVP

**Goal**: A platform can create an order via REST API, receive a unique order ID, and retrieve the order by ID — all with the Invoice Service completely absent.

**Independent Test**: `POST /orders` with valid payload → 201 with order ID + status "Created". `GET /orders/:id` → full order details. Invalid payload → 400 with validation error.

### Tests for User Story 1

- [ ] T037 [P] [US1] Write unit test in `services/orders/src/orders/dto/create-order.dto.test.ts` — validate Zod schema accepts valid payloads, rejects missing fields, rejects `price <= 0`, rejects `quantity < 1`
- [ ] T038 [P] [US1] Write integration test in `services/orders/src/orders/orders.controller.integration.test.ts` — `POST /orders` with valid body returns 201 + persists to MongoDB; invalid body returns 400; `GET /orders/:id` returns persisted order; `GET /orders/:nonexistent` returns 404

### Implementation for User Story 1

- [ ] T039 [P] [US1] Create Order Mongoose schema in `services/orders/src/orders/schemas/order.schema.ts` — fields: `price`, `quantity`, `product_id`, `customer_id`, `seller_id`, `status` (default: Created), with `timestamps: true` and indexes `{ seller_id: 1, createdAt: -1 }`, `{ customer_id: 1, createdAt: -1 }`
- [ ] T040 [P] [US1] Create `CreateOrderDto` Zod schema in `services/orders/src/orders/dto/create-order.dto.ts` — `price: z.number().positive()`, `quantity: z.number().int().min(1)`, `product_id: z.string().min(1)`, `customer_id: z.string().min(1)`, `seller_id: z.string().min(1)`
- [ ] T041 [US1] Implement `OrdersService.create()` in `services/orders/src/orders/orders.service.ts` — accepts validated DTO, creates order with status `Created`, returns persisted document (lean)
- [ ] T042 [US1] Implement `OrdersService.findById()` in `services/orders/src/orders/orders.service.ts` — finds by `_id`, throws `NotFoundError` if missing, returns lean document
- [ ] T043 [US1] Implement `OrdersController` in `services/orders/src/orders/orders.controller.ts` — `POST /orders` (create, returns 201), `GET /orders/:id` (findById, returns 200)
- [ ] T044 [US1] Implement `OrdersModule` in `services/orders/src/orders/orders.module.ts` — registers schema, provides service, declares controller
- [ ] T045 [US1] Run tests: execute `pnpm --filter @project-titan/orders test` and `pnpm --filter @project-titan/orders test:integration` — verify all US1 tests pass

**Checkpoint**: `POST /orders` creates an order, `GET /orders/:id` retrieves it. Integration tests pass with real MongoDB.

---

## Phase 4: User Story 2 — Seller Order Dashboard (Priority: P1)

**Goal**: A seller can list all their orders (filtered by `seller_id`) and view any single order's details.

**Independent Test**: Create multiple orders for different sellers → `GET /orders?seller_id=X` returns only seller X's orders. No cross-seller data leakage.

**Dependencies**: Requires US1 Order schema (completed in Phase 3)

### Tests for User Story 2

- [ ] T046 [P] [US2] Write integration test in `services/orders/src/orders/orders.list.integration.test.ts` — `GET /orders?seller_id=A` returns only seller A's orders; `GET /orders` without filter returns all orders; verify no cross-seller leakage with multi-seller dataset

### Implementation for User Story 2

- [ ] T047 [US2] Implement `OrdersService.findAll()` in `services/orders/src/orders/orders.service.ts` — accepts optional `seller_id` filter, returns lean documents sorted by `createdAt` descending, uses `.lean()` for read performance
- [ ] T048 [US2] Add `GET /orders` endpoint to `OrdersController` in `services/orders/src/orders/orders.controller.ts` — accepts `seller_id` query param, calls `findAll()`, returns 200
- [ ] T049 [US2] Run tests: execute `pnpm --filter @project-titan/orders test:integration` — verify US2 tests pass alongside US1 tests

**Checkpoint**: `GET /orders?seller_id=X` filters correctly. `GET /orders` returns all. All US1+US2 tests pass.

---

## Phase 5: User Story 3 — Order Fulfillment State Transitions (Priority: P1)

**Goal**: A seller can progress orders through the state machine (Created → Accepted → Shipping in progress → Shipped OR Created/Accepted → Rejected). Invalid transitions are rejected. Every successful transition emits a domain event via the Transactional Outbox.

**Independent Test**: Create an order, walk it through all valid transitions via `PATCH /orders/:id`. Verify invalid transitions (e.g., Shipped → Created) return 422. Verify outbox events are created atomically with status updates.

**Dependencies**: Requires US1 (order must exist to transition)

### Tests for User Story 3

- [ ] T050 [P] [US3] Write unit test in `services/orders/src/orders/orders.state-machine.test.ts` — verify `validateTransition()` pure function accepts all 5 valid transitions, rejects all invalid transitions (Shipped→*, Rejected→*, ShippingInProgress→Rejected, etc.)
- [ ] T051 [P] [US3] Write unit test in `services/orders/src/outbox/outbox.service.test.ts` — verify `createEvent()` builds correct `OrderStatusChangedEvent` payload with `order_id`, `previous_status`, `new_status`, `timestamp`
- [ ] T052 [P] [US3] Write integration test in `services/orders/src/orders/orders.transitions.integration.test.ts` — `PATCH /orders/:id` with valid transition updates status + creates outbox event in same transaction; invalid transition returns 422 + no outbox event; order not found returns 404
- [ ] T053 [P] [US3] Write integration test in `services/orders/src/outbox/outbox-dispatcher.integration.test.ts` — dispatcher polls PENDING events, publishes to RabbitMQ exchange, marks as PROCESSED; stuck PROCESSING events (lockedAt > 5min) are recovered

### Implementation for User Story 3

- [ ] T054 [P] [US3] Implement `validateTransition()` pure function in `services/orders/src/orders/orders.state-machine.ts` — export `VALID_TRANSITIONS` map and validation function returning boolean
- [ ] T055 [P] [US3] Create `UpdateOrderStatusDto` Zod schema in `services/orders/src/orders/dto/update-order-status.dto.ts` — `status: z.nativeEnum(OrderStatus)`
- [ ] T056 [P] [US3] Create OutboxEvent Mongoose schema in `services/orders/src/outbox/schemas/outbox-event.schema.ts` — fields: `aggregateId`, `eventType`, `payload` (Mixed), `status` (default: PENDING), `lockedAt` (nullable), with `timestamps: true` and index `{ status: 1, lockedAt: 1, createdAt: 1 }`
- [ ] T057 [US3] Implement `OutboxService.createEvent()` in `services/orders/src/outbox/outbox.service.ts` — accepts session (MongoDB transaction), aggregateId, eventType, payload; inserts into outbox collection within the provided transaction
- [ ] T058 [US3] Implement `OrdersService.updateStatus()` in `services/orders/src/orders/orders.service.ts` — starts MongoDB session/transaction, validates transition, updates order status, calls `OutboxService.createEvent()` within same transaction, commits; throws `InvalidTransitionError` on invalid transitions, `NotFoundError` if order missing, catches MongoDB `TransientTransactionError` and throws `ConflictError` (409) for concurrent modification
- [ ] T059 [US3] Add `PATCH /orders/:id` endpoint to `OrdersController` in `services/orders/src/orders/orders.controller.ts` — validates DTO, calls `updateStatus()`, returns updated order (200)
- [ ] T060 [US3] Implement `OutboxDispatcherService` in `services/orders/src/outbox/outbox-dispatcher.service.ts` — uses `@nestjs/schedule` `@Interval(2000)` to poll pending/stuck events via `findOneAndUpdate` with atomic lock, publishes to `orders.exchange` with routing key `order.<status>`, marks as PROCESSED on publisher confirm
- [ ] T061 [US3] Implement `OutboxModule` in `services/orders/src/outbox/outbox.module.ts` — registers OutboxEvent schema, provides OutboxService + OutboxDispatcherService, imports ScheduleModule + ClientsModule (RMQ)
- [ ] T062 [US3] Update `OrdersModule` to import `OutboxModule` and inject `OutboxService` into `OrdersService`
- [ ] T063 [US3] Run tests: execute `pnpm --filter @project-titan/orders test` and `pnpm --filter @project-titan/orders test:integration` — verify all US1+US2+US3 tests pass

**Checkpoint**: State machine enforced. Outbox events created atomically. Dispatcher publishes to RabbitMQ. All Orders Service tests green.

---

## Phase 6: User Story 4 — Seller Invoice Upload (Priority: P1)

**Goal**: A seller uploads a PDF invoice for an order via the Invoice Service. The file is stored via the Storage Adapter and the invoice record is created with `file_uri`. Non-PDF uploads are rejected. Duplicate uploads for the same order are rejected.

**Independent Test**: Upload a PDF for an order → 201 with invoice ID. Retrieve invoice → shows file_uri, no sent_timestamp. Upload non-PDF → 400. Upload duplicate → 409. All without the Orders Service running.

**Dependencies**: None (Invoice Service is independent; `order_id` is an opaque string)

### Tests for User Story 4

- [ ] T064 [P] [US4] Write unit test in `services/invoices/src/storage/local-storage.adapter.test.ts` — verify `save()` writes file to disk and returns correct `file_uri` path; verify file contents match input buffer
- [ ] T065 [P] [US4] Write unit test in `services/invoices/src/invoices/invoices.service.test.ts` — verify dispatch logic: `shouldDispatch()` returns true only when `order_shipped === true` AND `file_uri != null` AND `sent_timestamp === null`
- [ ] T066 [P] [US4] Write integration test in `services/invoices/src/invoices/invoices.upload.integration.test.ts` — `POST /invoices/:orderId/upload` with PDF creates invoice record with `file_uri`; non-PDF returns 400; duplicate upload for same order returns 409; `GET /invoices/:id` returns invoice; `GET /invoices?order_id=X` filters correctly

### Implementation for User Story 4

- [ ] T067 [P] [US4] Create Invoice Mongoose schema in `services/invoices/src/invoices/schemas/invoice.schema.ts` — fields: `order_id` (unique index), `order_shipped` (default: false), `file_uri` (nullable), `sent_timestamp` (nullable), with `timestamps: true` and indexes `{ order_id: 1 }` (unique), `{ sent_timestamp: -1 }`
- [ ] T068 [P] [US4] Implement `StorageService` interface in `services/invoices/src/storage/storage.interface.ts` — `save(file: Buffer, filename: string): Promise<string>`
- [ ] T069 [P] [US4] Implement `LocalStorageAdapter` in `services/invoices/src/storage/local-storage.adapter.ts` — writes to `./uploads/` directory, returns relative `file_uri`
- [ ] T070 [P] [US4] Implement `CloudStorageAdapter` placeholder in `services/invoices/src/storage/cloud-storage.adapter.ts` — throws "not implemented" for now; satisfies interface
- [ ] T071 [US4] Implement `StorageModule` in `services/invoices/src/storage/storage.module.ts` — uses `useFactory` with `ConfigService` to inject `LocalStorageAdapter` (dev) or `CloudStorageAdapter` (prod) based on `NODE_ENV`
- [ ] T072 [US4] Implement `InvoicesService.upload()` in `services/invoices/src/invoices/invoices.service.ts` — validates PDF MIME type, calls `StorageService.save()`, performs `findOneAndUpdate` with `{ upsert: true }` keyed on `order_id` setting `file_uri`; if document already has `file_uri`, throws `ConflictError`; checks dispatch condition after upsert
- [ ] T073 [US4] Implement `InvoicesService.findById()` and `InvoicesService.findAll()` in `services/invoices/src/invoices/invoices.service.ts` — `findById` throws `NotFoundError` if missing; `findAll` accepts optional `order_id` filter; both use `.lean()`
- [ ] T074 [US4] Implement `InvoicesController` in `services/invoices/src/invoices/invoices.controller.ts` — `POST /invoices/:orderId/upload` (multipart file upload via `@UseInterceptors(FileInterceptor)`, returns 201), `GET /invoices` (list, 200), `GET /invoices/:id` (detail, 200)
- [ ] T075 [US4] Implement `InvoicesModule` in `services/invoices/src/invoices/invoices.module.ts` — registers Invoice schema, provides InvoicesService, declares controller, imports StorageModule
- [ ] T076 [US4] Run tests: execute `pnpm --filter @project-titan/invoices test` and `pnpm --filter @project-titan/invoices test:integration` — verify all US4 tests pass

**Checkpoint**: Invoice upload works end-to-end. PDF validation enforced. Duplicate rejection works. All Invoice Service tests green.

---

## Phase 7: User Story 5 — Automated Invoice Dispatch on Shipment (Priority: P1)

**Goal**: When BOTH conditions are met (order shipped + invoice file present), the system automatically sets `sent_timestamp`. This works regardless of which condition is satisfied last. Dispatch is idempotent — no duplicate timestamps.

**Independent Test**: (a) Create order → upload invoice → transition to Shipped → verify `sent_timestamp` is set. (b) Create order → transition to Shipped → upload invoice → verify `sent_timestamp` is set immediately. (c) Replay event → verify timestamp NOT overwritten.

**Dependencies**: Requires US3 (outbox dispatcher publishes `order.shipped` events) and US4 (invoice record with `file_uri`)

### Tests for User Story 5

- [ ] T077 [P] [US5] Write integration test in `services/invoices/src/invoices/invoices.consumer.integration.test.ts` — consuming `order.shipped` event upserts `order_shipped: true`; if `file_uri` already present, `sent_timestamp` is set; if `file_uri` absent, no dispatch; duplicate events do NOT overwrite `sent_timestamp` (idempotency)
- [ ] T078 [P] [US5] Write integration test in `services/invoices/src/invoices/invoices.dispatch.integration.test.ts` — upload PDF when `order_shipped` already true → `sent_timestamp` set immediately; upload PDF when `order_shipped` false → no dispatch
- [ ] T079 [P] [US5] Write unit test in `services/invoices/src/invoices/invoices.dispatch-logic.test.ts` — verify `checkAndDispatch()` pure logic: dispatches only when both conditions met AND `sent_timestamp` is null; returns false otherwise

### Implementation for User Story 5

- [ ] T080 [US5] Implement `InvoicesConsumer` in `services/invoices/src/invoices/invoices.consumer.ts` — `@EventPattern('order.shipped')` handler that validates payload (order_id required), performs `findOneAndUpdate` with `{ upsert: true }` setting `order_shipped: true`, checks dispatch condition, sets `sent_timestamp` atomically if both conditions met, ACKs message; NACKs (no requeue) on validation failures
- [ ] T081 [US5] Update `InvoicesService.upload()` in `services/invoices/src/invoices/invoices.service.ts` — after successful file upsert, check if `order_shipped === true` on returned document; if yes AND `sent_timestamp === null`, atomically set `sent_timestamp`
- [ ] T082 [US5] Configure RabbitMQ consumer in `services/invoices/src/app.module.ts` — register `ClientsModule` with Transport.RMQ connecting to `invoice.order.events.queue`, bound to `orders.exchange` with routing key `order.shipped`, with DLX configuration (`x-dead-letter-exchange: invoice.dlx`)
- [ ] T083 [US5] Update `InvoicesModule` to declare `InvoicesConsumer` as a controller (NestJS microservice pattern)
- [ ] T084 [US5] Run tests: execute `pnpm --filter @project-titan/invoices test` and `pnpm --filter @project-titan/invoices test:integration` — verify all US4+US5 tests pass

**Checkpoint**: Invoice dispatch works from both directions. Idempotency verified. All Invoice Service tests green.

---

## Phase 8: End-to-End Validation

**Purpose**: Cross-service E2E tests verifying the full order-to-invoice-dispatch flow with both services running against real infrastructure

- [ ] T085 [US5] Write E2E test in `services/orders/src/e2e/order-lifecycle.e2e.test.ts` — full order lifecycle: create → accept → shipping → shipped, verify outbox events published to RabbitMQ
- [ ] T086 [US5] Write E2E test in `services/invoices/src/e2e/invoice-dispatch.e2e.test.ts` — invoice uploaded BEFORE order shipped: after `order.shipped` event consumed, `sent_timestamp` is set; invoice uploaded AFTER order shipped: `sent_timestamp` set immediately on upload
- [ ] T087 Run full test suite: execute `pnpm turbo run test` and `pnpm turbo run test:integration` — verify ALL tests pass across both services and all packages

**Checkpoint**: Full system works end-to-end. Both directions of dispatch verified.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Final validation, compliance check, and production readiness

- [ ] T088 [P] Run `pnpm turbo run lint` — verify zero lint violations across all packages and services
- [ ] T089 [P] Run `pnpm turbo run check-types` — verify zero TypeScript errors across all packages and services
- [ ] T090 [P] Run `pnpm turbo run build` — verify all packages and services compile successfully
- [ ] T091 Validate Docker Compose: run `docker compose up -d` and verify both services start, connect to MongoDB and RabbitMQ, and respond to health checks
- [ ] T092 Validate architectural compliance against the Constitution — verify: no `any` types, no `console.log`, no `class-validator`, all errors extend `AppError`, all inter-service communication via RabbitMQ (no HTTP between services), Pino logger only, Zod validation only
- [ ] T093 Run quickstart.md smoke test: execute the manual verification steps from `specs/001-order-invoice-marketplace/quickstart.md` against running Docker Compose environment

---

## Dependencies & Execution Order

### Phase Dependencies

```
Phase 1 (Setup) ─────────────────────────────────────────► No dependencies
    │
    ▼
Phase 2 (Foundational) ──────────────────────────────────► Blocks ALL user stories
    │
    ├─────────────────────────────────────────────────────┐
    ▼                                                     ▼
Phase 3 (US1) ──────────────────────────────────   Phase 6 (US4)
    │                                                     │
    ├──────────────────┐                                  │
    ▼                  ▼                                  │
Phase 4 (US2)    Phase 5 (US3)                            │
                       │                                  │
                       └──────────────────────────────────┘
                                      │
                                      ▼
                             Phase 7 (US5) ──────────────► Requires US3 + US4
                                      │
                                      ▼
                             Phase 8 (E2E) ──────────────► Requires US5
                                      │
                                      ▼
                             Phase 9 (Polish) ───────────► Final validation
```

### User Story Dependencies

| Story | Depends On | Can Parallel With |
|-------|-----------|-------------------|
| US1 — Order Intake | Phase 2 (Foundational) | US2, US4 |
| US2 — Seller Dashboard | Phase 2 + US1 (Order schema) | US4 |
| US3 — State Transitions | US1 (orders must exist) | US4 |
| US4 — Invoice Upload | Phase 2 (Foundational) | US1, US2, US3 |
| US5 — Auto Dispatch | US3 (outbox publishes) + US4 (invoice exists) | — |

### Within Each User Story

1. Tests written FIRST → verified FAILING (Red)
2. Schemas/DTOs before services
3. Services before controllers
4. Controllers before module wiring
5. All tests PASS after implementation (Green)
6. Refactor if needed (keeping tests green)

### Parallel Opportunities

**Phase 2 parallelism** (all different files):
- T009–T018: All package implementations can run simultaneously
- T019–T024 and T025–T030: Both service scaffolds in parallel
- T031–T036: All test infra + filters + pipes in parallel

**Cross-story parallelism** (different services):
- US1/US2/US3 (Orders Service) can run in parallel with US4 (Invoices Service)
- Only US5 requires both services

---

## Parallel Example: Phase 2 Foundation

```text
# All these touch different files — launch simultaneously:
T009: packages/types/src/index.ts
T011: packages/errors/src/index.ts
T014: packages/logger/src/index.ts
T016: packages/config/src/index.ts
T019: services/orders/package.json
T025: services/invoices/package.json
```

## Parallel Example: User Story 1

```text
# Tests first (both touch different files):
T037: services/orders/src/orders/dto/create-order.dto.test.ts
T038: services/orders/src/orders/orders.controller.integration.test.ts

# Then implementation (schemas + DTOs in parallel):
T039: services/orders/src/orders/schemas/order.schema.ts
T040: services/orders/src/orders/dto/create-order.dto.ts

# Then sequential (service depends on schema + DTO):
T041: orders.service.ts (create)
T042: orders.service.ts (findById)
T043: orders.controller.ts
T044: orders.module.ts
```

## Parallel Example: US4 alongside US3

```text
# These are in different services — fully parallel:
Developer A (Orders): T050–T063 (US3 state transitions + outbox)
Developer B (Invoices): T064–T076 (US4 invoice upload + storage)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL — blocks all stories)
3. Complete Phase 3: User Story 1 (Order Intake)
4. **STOP and VALIDATE**: `POST /orders` creates order, `GET /orders/:id` retrieves it
5. This is deployable — Orders Service accepts orders

### Incremental Delivery

1. Setup + Foundational → Foundation ready
2. US1 (Order Intake) → MVP! Orders can be created
3. US2 (Seller Dashboard) → Sellers can view their orders
4. US3 (State Transitions) → Orders progress through lifecycle + events published
5. US4 (Invoice Upload) → Sellers can upload invoices (parallel with US3)
6. US5 (Auto Dispatch) → Full system: invoices dispatched automatically
7. E2E + Polish → Production-ready

### Single Developer Strategy (Sequential)

Phase 1 → Phase 2 → Phase 3 (US1) → Phase 4 (US2) → Phase 5 (US3) → Phase 6 (US4) → Phase 7 (US5) → Phase 8 → Phase 9

### Two Developer Strategy (Parallel)

- **Dev A** (Orders): Phase 1 → Phase 2 (packages + orders scaffold) → US1 → US2 → US3
- **Dev B** (Invoices): Phase 2 (invoices scaffold) → US4 → US5 (after Dev A completes US3)
- **Together**: Phase 8 (E2E) → Phase 9 (Polish)

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks in same phase
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable after its dependencies
- TDD is mandatory: write tests FIRST, verify they FAIL, then implement
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- All `*.test.ts` files run via `vitest.config.ts`; all `*.integration.test.ts` via `vitest.integration.config.ts`
