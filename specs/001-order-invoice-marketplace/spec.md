# Feature Specification: Marketplace Order & Invoice Management

**Feature Branch**: `001-order-invoice-marketplace`

**Created**: 2026-05-31

**Status**: Draft

## User Scenarios & Testing

### User Story 1 - Order Placement (Priority: P1)

A marketplace client (buyer) submits a new order containing one or more product line
items and a shipping address. The system accepts the request, assigns a unique order ID,
and sets the order to a PENDING state awaiting operator confirmation.

**Why this priority**: This is the entry point of the entire lifecycle. Without order
creation, no subsequent flow (confirmation, shipment, invoicing) can occur.

**Independent Test**: An order can be created via the API, its ID returned, and the
PENDING status confirmed by querying the order — all without any other service running.

**Acceptance Scenarios**:

1. **Given** a valid order payload with buyer ID, line items (product ID, name, quantity,
   unit price), and shipping address, **When** the buyer submits the order, **Then** the
   system creates the order with status PENDING and returns a unique order ID.
2. **Given** an order payload missing required fields (e.g., no line items or no buyer
   ID), **When** submitted, **Then** the system rejects the request with a descriptive
   validation error.
3. **Given** a valid order, **When** the buyer queries its status by order ID, **Then**
   the system returns the full order details including current status and line items.

---

### User Story 2 - Order Lifecycle State Transitions (Priority: P1)

A marketplace operator (seller or admin) progresses an order through a defined state
machine. Valid transitions are:

```
PENDING → CONFIRMED → SHIPPED → DELIVERED
PENDING → CANCELLED
CONFIRMED → CANCELLED
```

Any other transition (e.g., SHIPPED → CANCELLED, DELIVERED → CONFIRMED) is invalid and
must be rejected.

**Why this priority**: State management is the core domain of the Order Service. Every
other flow — including invoice generation — depends on these transitions firing correctly.

**Independent Test**: An order can be created and transitioned through all valid states
via the API, with invalid transitions rejected, entirely within the Order Service.

**Acceptance Scenarios**:

1. **Given** an order in PENDING state, **When** an operator confirms it, **Then** the
   order status changes to CONFIRMED and a state-transition event is emitted.
2. **Given** an order in CONFIRMED state, **When** an operator marks it shipped, **Then**
   the order status changes to SHIPPED and an `order.shipped` domain event is emitted.
3. **Given** an order in SHIPPED state, **When** an operator marks it delivered, **Then**
   the order status changes to DELIVERED.
4. **Given** an order in PENDING or CONFIRMED state, **When** an operator cancels it,
   **Then** the order status changes to CANCELLED.
5. **Given** an order in SHIPPED or DELIVERED state, **When** cancellation is attempted,
   **Then** the system rejects the request with a clear error indicating the transition is
   not permitted.
6. **Given** any valid state transition occurs, **When** the transition completes, **Then**
   a domain event capturing the old state, new state, order ID, and timestamp is emitted.

---

### User Story 3 - Automatic Invoice Generation on Shipment (Priority: P1)

When an order transitions to SHIPPED, the Invoice Service automatically detects the event
and generates a corresponding invoice. This is the primary integration point between the
two services and represents the core business rule: "invoice on shipment."

**Why this priority**: This is the central cross-service business requirement. Invoicing
on shipment is non-negotiable and must be reliable, idempotent, and traceable.

**Independent Test**: By publishing an `order.shipped` event (or triggering the
transition in a test environment), the Invoice Service can be verified to create exactly
one invoice with correct details.

**Acceptance Scenarios**:

1. **Given** an order transitions to SHIPPED, **When** the Invoice Service processes the
   event, **Then** exactly one invoice is created, linked to the order, containing buyer
   details, all line items, and the total amount.
2. **Given** an `order.shipped` event is received for an order that already has an
   invoice, **When** the Invoice Service processes it, **Then** no second invoice is
   created (idempotency guaranteed).
3. **Given** an invoice is generated, **When** examined, **Then** it contains: invoice
   ID, order ID, buyer ID, line items (product ID, name, quantity, unit price), total
   amount, and issued timestamp.

---

### User Story 4 - Invoice Retrieval (Priority: P2)

A marketplace client can retrieve the invoice associated with a shipped or delivered
order by providing the order ID.

**Why this priority**: While core invoicing (P1) is the business rule, retrieval is the
mechanism by which the invoice becomes useful. This is P2 because the Invoice Service
can function — and be verified — independently of a retrieval endpoint.

**Independent Test**: After an invoice is generated, it can be fetched by order ID and
verified to contain the expected data.

**Acceptance Scenarios**:

1. **Given** a shipped order with a generated invoice, **When** a client requests the
   invoice by order ID, **Then** the system returns the full invoice details.
2. **Given** an order that has not yet been shipped (no invoice exists), **When** a
   client requests an invoice by order ID, **Then** the system returns a clear
   not-found response.

---

### Edge Cases

- What happens when the Invoice Service is temporarily unavailable and the `order.shipped`
  event cannot be processed? (Assumed: event is retained in the broker queue and retried;
  Dead Letter Queue captures unprocessable messages.)
- What happens if a shipped order contains a line item with a zero or negative price?
  (Assumed: order creation validation rejects non-positive unit prices.)
- What happens if two concurrent requests attempt to transition the same order
  simultaneously? (Assumed: the system serialises state changes and returns an error for
  the conflicting request.)

## Requirements

### Functional Requirements

- **FR-001**: The system MUST accept order creation requests containing: buyer ID, one or
  more line items (product ID, product name, quantity ≥ 1, unit price > 0), and a shipping
  address.
- **FR-002**: The system MUST assign each order a unique identifier and initialise its
  status to PENDING upon creation.
- **FR-003**: The system MUST enforce the following valid state transitions only:
  PENDING → CONFIRMED, CONFIRMED → SHIPPED, SHIPPED → DELIVERED,
  PENDING → CANCELLED, CONFIRMED → CANCELLED.
- **FR-004**: The system MUST reject any state transition not listed in FR-003 with a
  descriptive error.
- **FR-005**: The Order Service MUST emit a domain event on every successful state
  transition, capturing: order ID, previous state, new state, and timestamp.
- **FR-006**: The Invoice Service MUST subscribe to `order.shipped` events and
  automatically generate an invoice for each event received.
- **FR-007**: Invoice generation MUST be idempotent — receiving the same `order.shipped`
  event more than once MUST NOT produce more than one invoice per order.
- **FR-008**: A generated invoice MUST contain: invoice ID, order ID, buyer ID, all line
  items (product ID, product name, quantity, unit price), total amount (sum of line item
  subtotals), and issued timestamp.
- **FR-009**: The system MUST allow retrieval of an order by its order ID, returning
  current status and all line items.
- **FR-010**: The Invoice Service MUST allow retrieval of an invoice by order ID.

### Key Entities

- **Order**: Represents a buyer's purchase request.
  Attributes: order ID, buyer ID, line items, shipping address, status, created-at,
  updated-at.
- **Line Item**: A single product within an order.
  Attributes: product ID, product name, quantity, unit price.
- **Order State Event**: A record of a single state transition.
  Attributes: order ID, from-state, to-state, actor ID, occurred-at.
- **Invoice**: A billing record automatically generated when an order is shipped.
  Attributes: invoice ID, order ID, buyer ID, line items (snapshot), total amount,
  issued-at.

## Success Criteria

### Measurable Outcomes

- **SC-001**: A buyer can place an order and receive a confirmation with an order ID
  within 1 second under normal operating conditions.
- **SC-002**: 100% of invalid state transitions are rejected with a descriptive,
  actionable error message — no silent failures or incorrect state writes.
- **SC-003**: An invoice is automatically generated within 5 seconds of an order
  transitioning to SHIPPED under normal operating conditions.
- **SC-004**: The duplicate-invoice rate is 0% — no order ever has more than one invoice,
  even under repeated or replayed event delivery.
- **SC-005**: Order and invoice data remain consistent across both services — every
  shipped order has exactly one corresponding invoice once the event is processed.

## Assumptions

- Product catalogue management (creating, listing, or pricing products) is out of scope;
  product details are supplied by the API caller at order creation time.
- Payment processing is out of scope; the system assumes payment is handled externally
  prior to order placement.
- Invoice delivery (email dispatch, PDF export) is out of scope; invoices are accessible
  exclusively via the Invoice Service API.
- Authentication and authorisation are out of scope per the project constitution; actor
  IDs are passed in request context without enforcement.
- The system comprises exactly two backend services: (1) **Order Service** — owns the
  order lifecycle; (2) **Invoice Service** — owns invoice creation and retrieval.
- Services communicate exclusively via asynchronous domain events; direct service-to-service
  HTTP calls for event-driven flows are not used.
- The Order Service is the authoritative source of truth for order state; the Invoice
  Service is the authoritative source of truth for invoices.
- A single MongoDB replica-set instance is available to both services for durable,
  transactional storage.
- A RabbitMQ broker is available for event publishing and consumption.
