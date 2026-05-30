<!--
SYNC IMPACT REPORT
Version Change: 1.0.0 → 1.1.0
Modified Principles:
  - I. Monorepo Architecture & Tech Stack → expanded with Docker Compose infra req
  - IV. Opinionated Technology Practices → validation softened to Zod-based (nestjs-zod
    or raw Zod + custom pipe); added ESLint flat config standard
  - V. Operational & Execution Constraints → expanded with explicit domain boundaries
Added Sections:
  - VI. Strict Domain Boundaries (from SPEC.md §2)
  - Authoritative Documents (SPEC.md + .agent-context references)
  - Verification & Completion Criteria (from SPEC.md §7)
Removed Sections: None
Templates Updated:
  ✅ .specify/memory/constitution.md (this file)
  ✅ .specify/templates/plan-template.md (Constitution Check — Domain Boundaries gate added)
  ✅ .specify/templates/spec-template.md (no structural changes required)
  ✅ .specify/templates/tasks-template.md (no structural changes required)
Follow-up TODOs: None — all fields resolved from codebase inspection and SPEC.md.
-->

# Project Titan Constitution

## Core Principles

### I. Monorepo Architecture & Tech Stack (NON-NEGOTIABLE)

This project is a pnpm-workspace monorepo orchestrated by Turborepo. All backend
services MUST be written in strict TypeScript (≥5.9) targeting Node.js (≥24). NestJS 11
is the ONLY permitted HTTP/RPC framework — direct use of Express, Fastify, or any other
Node.js framework is forbidden.

**Package Manager**: pnpm (≥11.5) with workspace protocol (`workspace:*`) for internal
dependencies. All shared packages export from `dist/` — consumers MUST build before use.

**Database**: MongoDB (≥7) accessed exclusively via `@nestjs/mongoose`. The MongoDB
deployment MUST run as a single-node replica set (`--replSet rs0`) to enable multi-document
ACID transactions. No other databases are permitted as primary persistence.

**Async Messaging**: All inter-service asynchronous communication MUST use RabbitMQ via
`@nestjs/microservices` `Transport.RMQ` and `@EventPattern` decorators. REST/HTTP calls
between services for event-driven flows are forbidden.

**Infrastructure**: Docker Compose MUST define the full local development environment
(MongoDB with replica set, RabbitMQ with management plugin, both application services).
All services MUST declare health checks and dependency ordering via `depends_on` with
`condition: service_healthy`.

**Compilation**: TypeScript `strict: true`, `target: ES2022`, `module: commonjs`,
`emitDecoratorMetadata: true`, `experimentalDecorators: true`. All services MUST extend
`tsconfig.base.json` at the repository root.

**Rationale**: A uniform, opinionated stack eliminates entire classes of errors from
technology mismatch and enables shared infrastructure (Turborepo pipelines, shared Docker
Compose, shared test utilities) that only functions when all services share the same
runtime.

### II. Code Organization & Reuse Policy

Services reside in `services/`. Shared, domain-agnostic code resides in `packages/`.
Domain-specific logic MUST remain isolated within its owning service — cross-service
imports of domain modules are forbidden.

**Before implementing any utility, error type, logger, or configuration**, the agent MUST
search the `packages/` directory — specifically:
- `packages/types` — Domain interfaces and enums (`OrderStatus`, `Order`, `Invoice`)
- `packages/errors` — Custom error base classes (e.g., `AppError`)
- `packages/logger` — Pino-based logger (`pino`, `nestjs-pino`, `pino-http`)
- `packages/config` — NestJS config validation (`@nestjs/config`)

**Rule of Three**: Code MUST NOT be extracted into a shared package unless it is either
(a) strictly generic infrastructure with no domain semantics, or (b) the exact same logic
is replicated verbatim across three or more distinct services. Premature abstraction that
encodes domain concepts in shared packages is a constitutional violation.

**Rationale**: Loose coupling prevents the distributed monolith anti-pattern. The Rule of
Three guards against over-engineering while enabling reuse of genuine infrastructure.

### III. Strict Agentic TDD (NON-NEGOTIABLE)

Test-Driven Development is mandatory. The agent MUST execute a strict Red-Green-Refactor
loop using its terminal/tool-execution capabilities. Skipping the Red step is a violation.

**The Execution Protocol**:
1. **Red** — Write the test file first. Execute the test runner and explicitly log the
   failure output before any application code is written.
2. **Green** — Write the minimal implementation to satisfy the requirement. Execute the
   test runner again and confirm a passing result.
3. **Refactor** — Clean up the code while continuously re-running the tests to ensure
   the behavior remains green.

**Test Categories**:
- **Unit Tests** (`*.test.ts`, co-located): Pure functions, entities, state machines, error
  classes. Zero framework overhead — no NestJS module bootstrap, no database or broker.
- **Integration Tests** (`*.integration.test.ts`, co-located): Use NestJS `TestingModule`.
  Mocking the database or broker layer is STRICTLY FORBIDDEN. Real MongoDB and RabbitMQ
  infrastructure MUST be provisioned dynamically using Testcontainers (`@testcontainers/
  mongodb`, `@testcontainers/rabbitmq`).
- **E2E Tests**: Use Supertest against a fully bootstrapped NestJS application to validate
  complete REST pathways end-to-end.

**Test Runner**: Vitest (≥4) with V8 coverage provider. Root `vitest.config.ts` defines
shared defaults (`globals: true`, `environment: 'node'`). Each service has its own
`vitest.config.ts` (unit) and `vitest.integration.config.ts` (integration, 60s timeout).

**Rationale**: Agents that skip the Red step produce tests that validate nothing because
they are written to match already-working code. An observed failure is proof the test is
real and the requirement is not yet satisfied.

### IV. Opinionated Technology Practices

The following rules are non-negotiable and apply across all services:

**TypeScript**: The `any` type is FORBIDDEN. Use `unknown` with explicit type-narrowing
for dynamic runtime shapes.

**Validation**: All request data validation MUST use Zod-based DTOs. The preferred
integration is `nestjs-zod` with `createZodDto` and a global `ZodValidationPipe`.
If `nestjs-zod` is unavailable for the current NestJS version, raw Zod schemas with a
custom NestJS pipe are acceptable. `class-validator` and `class-transformer` are
FORBIDDEN in all cases.

**MongoDB / Mongoose**: All read-only queries MUST append `.lean()` to avoid document
instantiation overhead. All database indexes MUST be explicitly declared within the
Mongoose schema definition — no implicit or post-hoc index creation.

**Transactional Outbox**: To prevent dual-write failures, every operation that updates
entity state AND produces a domain event MUST execute both the entity update and the
`outbox` collection insert inside a single MongoDB ACID transaction. Direct publishing
to RabbitMQ from business logic is FORBIDDEN.

**RabbitMQ / Idempotency**: All `@EventPattern` handlers MUST be idempotent. Deduplication
MUST use atomic operations or natural unique keys (e.g., `order_id`). Dead Letter Exchanges
(`<service>.dlx`) and Dead Letter Queues MUST be configured to intercept unprocessable
messages.

**Error Handling**: Generic `Error` instances MUST NOT be thrown. All errors MUST extend
`AppError` from `packages/errors` and MUST map to a deterministic HTTP status code via a
NestJS Exception Filter.

**Linting**: ESLint (≥10) with flat config (`eslint.config.mjs`). Uses `@eslint/js`
recommended + `typescript-eslint` recommended ruleset. `dist/` and `node_modules/` are
globally ignored.

**Rationale**: Each rule targets a specific failure mode observed in distributed TypeScript
systems: runtime type unsafety, validation gaps, N+1 query overhead, dual-write data loss,
duplicate message side effects, and opaque error propagation.

### V. Operational & Execution Constraints

- **Logging**: Pino (via `nestjs-pino`) is the only permitted logger. `console.log` and
  `console.error` are FORBIDDEN in application code.
- **Scope Boundary**: Authentication, frontend code, and UI elements are OUT OF SCOPE.
  This is strictly a backend system.
- **Single Product Constraint**: An order references exactly ONE product. Arrays of line
  items are NOT supported in this release.
- **Spec-Kit Task Generation**: Every `speckit.tasks` output MUST include an explicit task
  to "Validate architectural compliance against the Constitution" via terminal execution
  before the final implementation commit task.

**Rationale**: Consistent structured logging enables log aggregation without custom parsing.
Strict scope boundaries prevent feature creep. The mandatory compliance gate prevents
constitution drift from accumulating silently across features.

### VI. Strict Domain Boundaries (NON-NEGOTIABLE)

The following domains are explicitly OUT OF SCOPE. The agent MUST NOT implement, design,
or scaffold any infrastructure for these concerns:

- **Users/Customers Domain**: No user authentication, registration, or customer database.
  Customer IDs are treated as arbitrary opaque strings.
- **Products Domain**: No product catalog, search, or pricing engine. Product IDs are
  treated as arbitrary opaque strings.
- **Invoice Generation**: No PDF generation logic. The invoice file is a binary upload
  accepted and stored as-is.
- **Payment Processing**: No payment gateway integration. Payment is assumed complete
  before order intake.
- **Multi-Product Orders**: Each order covers exactly one product. No cart or line-item
  arrays.
- **Framework Deviations**: Strictly use the specified tech stack. Do not introduce
  alternative libraries (e.g., Fastify instead of Express adapter, Winston instead of
  Pino, TypeORM instead of Mongoose).

**Rationale**: These boundaries prevent scope creep and over-engineering. An agent that
builds authentication scaffolding or product catalog infrastructure is wasting tokens and
introducing untested, unnecessary code that will never be called.

## Authoritative Documents

The following documents form the project's architectural source of truth. The agent MUST
read and adhere to them before implementing any feature code:

| Document | Location | Purpose |
|----------|----------|---------|
| System Design | `.agent-context/system-design.md` | Architecture, RabbitMQ topology, outbox dispatcher |
| Database Design | `.agent-context/database-design.md` | MongoDB schemas, indexes, collection design |
| TDD Strategy | `.agent-context/tdd-strategy.md` | Test categories, acceptance criteria |
| Feature Spec | `specs/001-order-invoice-marketplace/spec.md` | User stories, acceptance scenarios, FRs |

These documents are complementary — the Constitution defines *how* to build; the design
documents define *what* to build; the spec defines *why* and *for whom*.

## Agentic Execution Protocol

This section codifies the behavior required of any AI agent working on this project:

- The agent MUST run tests after every material code change and log the result before
  proceeding to the next task.
- The agent MUST search `packages/` before creating any new shared utility (Principle II).
- The agent MUST verify Transactional Outbox usage before committing any service that
  writes to MongoDB and publishes a domain event.
- The agent MUST NOT use `any`, `console.log`, or import from a sibling service's domain
  layer.
- The agent MUST NOT implement any functionality listed in Principle VI (Strict Domain
  Boundaries) regardless of how "helpful" it might appear.
- The agent MUST read `.agent-context/system-design.md` and `.agent-context/
  database-design.md` before implementing any persistence or messaging code.
- When generating tasks, the agent MUST include a "Validate architectural compliance
  against the Constitution" step with explicit terminal execution before the commit task.

## Architecture Compliance Gates

Every `plan.md` MUST verify the following gates before Phase 0 research begins and again
after Phase 1 design:

| Gate | Check |
|------|-------|
| Framework | Service uses NestJS 11 — no raw Express/Fastify |
| Database | Only MongoDB via `@nestjs/mongoose` with `--replSet rs0` |
| Messaging | Inter-service events use `Transport.RMQ` / `@EventPattern` |
| Validation | Zod-based DTOs — no `class-validator` / `class-transformer` |
| Type Safety | No `any` usage anywhere in service code |
| Outbox Pattern | Dual-write operations wrapped in MongoDB ACID transactions |
| Error Types | All thrown errors extend `AppError` from `packages/errors` |
| Shared Code | New utilities checked against `packages/` before creation (Rule of Three) |
| TDD Protocol | Red-Green-Refactor cycle executed and terminal output logged |
| Logging | Only Pino — no `console.log` or `console.error` |
| Domain Boundaries | No auth, product catalog, PDF generation, or payment code |

## Verification & Completion Criteria

A feature is considered COMPLETE only when ALL of the following pass:

1. `pnpm turbo run build` — All packages and services compile without errors.
2. `pnpm turbo run test` — All unit tests pass across all packages and services.
3. `pnpm turbo run test:integration` — All integration tests pass with real Testcontainers
   infrastructure (requires Docker).
4. `pnpm turbo run lint` — Zero lint violations.
5. `pnpm turbo run check-types` — Zero TypeScript errors.
6. `docker compose up` — Both services start successfully and respond to health checks.

The agent MUST NOT declare a task complete until steps 1–5 are verified via terminal
execution. Step 6 is validated during E2E testing or manual verification.

## Governance

This Constitution supersedes all other practices, README instructions, and team conventions.
Any deviation requires a formal amendment:

1. **Propose**: Open a PR with the proposed change to `.specify/memory/constitution.md`,
   state the principle being amended, and document the rationale.
2. **Justify**: Explain why the existing rule cannot accommodate the requirement and why no
   simpler alternative exists.
3. **Version**: Increment `CONSTITUTION_VERSION` per semantic versioning rules:
   - **MAJOR**: Removal or fundamental redefinition of an existing principle.
   - **MINOR**: Addition of a new principle or materially expanded guidance.
   - **PATCH**: Clarifications, wording improvements, non-semantic refinements.
4. **Update `LAST_AMENDED_DATE`** to the merge date in ISO format (YYYY-MM-DD).
5. **Propagate**: Update all dependent templates (plan, spec, tasks) as required and record
   changes in the Sync Impact Report at the top of this file.
6. **Review**: All implementation plans MUST include a completed Constitution Check table.
   Violations MUST be documented in the `Complexity Tracking` table in `plan.md`.

All agents and contributors MUST verify compliance against this Constitution during plan
creation and again before final commits.

**Version**: 1.1.0 | **Ratified**: 2026-05-31 | **Last Amended**: 2026-05-31
