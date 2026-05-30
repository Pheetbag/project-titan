<!--
SYNC IMPACT REPORT
Version Change: unversioned → 1.0.0
Modified Principles: N/A (initial ratification — no prior version)
Added Sections:
  - I. Monorepo Architecture & Tech Stack
  - II. Code Organization & Reuse Policy
  - III. Strict Agentic TDD
  - IV. Opinionated Technology Practices
  - V. Operational & Execution Constraints
  - Agentic Execution Protocol
  - Architecture Compliance Gates
  - Governance
Removed Sections: N/A (initial version)
Templates Updated:
  ✅ .specify/memory/constitution.md (this file)
  ✅ .specify/templates/plan-template.md (Constitution Check section updated with project-specific gates)
  ✅ .specify/templates/tasks-template.md (Path Conventions updated to monorepo layout)
  ✅ .specify/templates/spec-template.md (no structural changes required; constraints are additive)
Follow-up TODOs: None — all fields resolved from user input.
-->

# Project Titan Constitution

## Core Principles

### I. Monorepo Architecture & Tech Stack (NON-NEGOTIABLE)

This project is a pnpm-workspace monorepo orchestrated by Turborepo. All backend
services MUST be written in strict TypeScript (≥5) targeting Node.js (≥24). NestJS 11
is the ONLY permitted HTTP/RPC framework — direct use of Express, Fastify, or any other
Node.js framework is forbidden.

**Database**: MongoDB accessed exclusively via `@nestjs/mongoose`. The MongoDB deployment
MUST run as a single-node replica set (`--replSet rs0`) to enable ACID transactions.
No other databases are permitted as primary persistence.

**Async Messaging**: All inter-service asynchronous communication MUST use RabbitMQ via
`@nestjs/microservices` `Transport.RMQ` and `@EventPattern` decorators. REST/HTTP calls
between services for event-driven flows are forbidden.

**Rationale**: A uniform, opinionated stack eliminates entire classes of errors from
technology mismatch and enables shared infrastructure (Turborepo pipelines, shared Docker
Compose, shared test utilities) that only functions when all services share the same runtime.

### II. Code Organization & Reuse Policy

Services reside in `services/`. Shared, domain-agnostic code resides in `packages/`.
Domain-specific logic MUST remain isolated within its owning service — cross-service
imports of domain modules are forbidden.

**Before implementing any utility, error type, logger, or configuration**, the agent MUST
search the `packages/` directory — specifically:
- `packages/types`
- `packages/errors`
- `packages/logger`
- `packages/config`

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
  infrastructure MUST be provisioned dynamically using Testcontainers.
- **E2E Tests**: Use Supertest against a fully bootstrapped NestJS application to validate
  complete REST pathways end-to-end.

**Rationale**: Agents that skip the Red step produce tests that validate nothing because
they are written to match already-working code. An observed failure is proof the test is
real and the requirement is not yet satisfied.

### IV. Opinionated Technology Practices

The following rules are non-negotiable and apply across all services:

**TypeScript**: The `any` type is FORBIDDEN. Use `unknown` with explicit type-narrowing
for dynamic runtime shapes.

**Validation**: All data validation MUST use `nestjs-zod`. DTOs MUST be created with
`createZodDto`. `ZodValidationPipe` MUST be applied globally. `class-validator` and
`class-transformer` are FORBIDDEN.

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

**Rationale**: Each rule targets a specific failure mode observed in distributed TypeScript
systems: runtime type unsafety, validation gaps, N+1 query overhead, dual-write data loss,
duplicate message side effects, and opaque error propagation.

### V. Operational & Execution Constraints

- **Logging**: Pino is the only permitted logger. `console.log` and `console.error` are
  FORBIDDEN in application code.
- **Scope Boundary**: Authentication, frontend code, and UI elements are OUT OF SCOPE.
  This is strictly a backend system.
- **Spec-Kit Task Generation**: Every `speckit.tasks` output MUST include an explicit task
  to "Validate architectural compliance against the Constitution" via terminal execution
  before the final implementation commit task.

**Rationale**: Consistent structured logging enables log aggregation without custom parsing.
Strict scope boundaries prevent feature creep. The mandatory compliance gate prevents
constitution drift from accumulating silently across features.

## Agentic Execution Protocol

This section codifies the behavior required of any AI agent working on this project:

- The agent MUST run tests after every material code change and log the result before
  proceeding to the next task.
- The agent MUST search `packages/` before creating any new shared utility (Principle II).
- The agent MUST verify Transactional Outbox usage before committing any service that
  writes to MongoDB and publishes a domain event.
- The agent MUST NOT use `any`, `console.log`, or import from a sibling service's domain
  layer.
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
| Validation | Only `nestjs-zod` / `createZodDto` — no `class-validator` |
| Type Safety | No `any` usage anywhere in service code |
| Outbox Pattern | Dual-write operations wrapped in MongoDB ACID transactions |
| Error Types | All thrown errors extend `AppError` from `packages/errors` |
| Shared Code | New utilities checked against `packages/` before creation (Rule of Three) |
| TDD Protocol | Red-Green-Refactor cycle executed and terminal output logged |
| Logging | Only Pino — no `console.log` or `console.error` |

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

**Version**: 1.0.0 | **Ratified**: 2026-05-31 | **Last Amended**: 2026-05-31
