# Feature Specification: Marketplace Order & Invoice Management

**Feature Branch**: `001-order-invoice-marketplace`

**Created**: 2026-05-31

**Status**: Refined

## User Personas

- **Customer**: Purchases a product on the marketplace and expects timely fulfillment and
  correct invoicing. Does not directly interact with this system beyond order placement.
- **Seller**: A third-party merchant who views incoming orders, progresses their fulfillment
  status, and uploads official invoice documents.
- **Platform / System**: The background orchestrator that intakes orders from checkout and
  automatically dispatches invoices when business conditions are met.

## User Scenarios & Testing

### User Story 1 - Order Intake (Priority: P1)

The platform intakes an order originating from a customer checkout. Each order covers the
purchase of exactly one product by one customer from one seller. The system records the
order and places it in the *Created* state, making it immediately visible to the
responsible seller.

**Why this priority**: Order intake is the system entry point. No seller workflow or
invoice flow can proceed without a persisted order in the *Created* state.

**Independent Test**: An order creation request can be submitted to the Order Service
API, a unique order ID returned, and the *Created* status confirmed — entirely without
the Invoice Service running.

**Acceptance Scenarios**:

1. **Given** a valid order payload containing product reference, quantity ≥ 1, unit price
   > 0, customer reference, and seller reference, **When** the platform submits the order,
   **Then** the system creates the order with status *Created* and returns a unique order
   ID.
2. **Given** an order payload missing a required field (e.g., no product reference, no
   seller reference, or quantity < 1), **When** submitted, **Then** the system rejects the
   request with a descriptive validation error and creates no order.
3. **Given** a successfully created order, **When** its details are retrieved by order ID,
   **Then** the response includes: order ID, product reference, quantity, unit price,
   customer reference, seller reference, and status *Created*.

---

### User Story 2 - Seller Order Dashboard (Priority: P1)

A seller can retrieve a list of all orders assigned to them and view the full details of
any individual order, enabling them to manage their fulfillment workload.

**Why this priority**: Sellers cannot act on orders they cannot see. This is a prerequisite
for all fulfillment status updates.

**Independent Test**: Given multiple orders assigned to a seller (and none to other sellers),
the list endpoint returns only those orders, and the detail endpoint returns the correct
single order.

**Acceptance Scenarios**:

1. **Given** a seller has multiple orders assigned to them, **When** they request their
   order list, **Then** the system returns all orders belonging to that seller with their
   current statuses.
2. **Given** a seller has orders and another seller also has orders, **When** seller A
   requests their list, **Then** only seller A's orders are returned — no cross-seller
   data leakage.
3. **Given** an order ID belonging to a seller, **When** the seller requests its detail,
   **Then** the system returns the full order record including all fields and current status.
4. **Given** an order ID that does not exist, **When** detail is requested, **Then** the
   system returns a clear not-found response.

---

### User Story 3 - Order Fulfillment State Transitions (Priority: P1)

A seller progresses an order through the fulfillment pipeline. The valid state machine is:

```
Created → Accepted
Created → Rejected
Accepted → Rejected
Accepted → Shipping in progress
Shipping in progress → Shipped
```

Any other transition (e.g., Shipped → Accepted, Rejected → Accepted) is invalid and must
be rejected. The system emits a domain event on every successful transition.

**Why this priority**: The state machine is the backbone of the fulfillment domain.
Correctness of transitions is non-negotiable; the invoice dispatch business rule depends
on the *Shipped* state being authoritative.

**Independent Test**: An order can be created and walked through all valid paths (including
the rejection path) via the API, with each invalid transition explicitly verified to fail.

**Acceptance Scenarios**:

1. **Given** an order in *Created* state, **When** a seller accepts it, **Then** the
   status changes to *Accepted* and a state-change domain event is emitted.
2. **Given** an order in *Created* or *Accepted* state, **When** a seller rejects it,
   **Then** the status changes to *Rejected* and a state-change domain event is emitted.
3. **Given** an order in *Accepted* state, **When** a seller marks it as shipping in
   progress, **Then** the status changes to *Shipping in progress* and a domain event is
   emitted.
4. **Given** an order in *Shipping in progress* state, **When** a seller marks it shipped,
   **Then** the status changes to *Shipped* and an `order.shipped` domain event is emitted.
5. **Given** an order in *Shipped* or *Rejected* state, **When** any further transition is
   attempted, **Then** the system rejects the request with a clear error.
6. **Given** an order in *Shipping in progress* state, **When** rejection is attempted,
   **Then** the system rejects the request (physical work has begun; rejection is no
   longer permitted).

---

### User Story 4 - Seller Invoice Upload (Priority: P1)

A seller uploads a PDF invoice document and attaches it to a specific order. The invoice
document is stored by the Invoice Service and associated with the order reference. This
is the seller's mechanism for providing official financial documentation.

**Why this priority**: Invoice upload is a prerequisite for the automated dispatch flow.
Without a PDF on file, dispatch cannot occur even when the order is shipped.

**Independent Test**: A PDF can be uploaded for an existing order via the Invoice Service
API, and the stored invoice record (without dispatch timestamp) can be retrieved by order
reference — independently of any order state changes.

**Acceptance Scenarios**:

1. **Given** an existing order reference, **When** a seller uploads a PDF invoice for
   that order, **Then** the system stores the invoice and returns a unique invoice ID.
2. **Given** an invoice has been uploaded for an order, **When** retrieved by order
   reference, **Then** the response contains the invoice ID, order reference, and
   indicates no dispatch has occurred yet (dispatch timestamp absent).
3. **Given** a seller attempts to upload a non-PDF document, **When** submitted, **Then**
   the system rejects the upload with a clear validation error.
4. **Given** a seller attempts to upload an invoice for any order reference (including one
   that may not yet exist in the Orders Service), **When** submitted, **Then** the system
   accepts the upload and creates the invoice record. Dispatch will only activate when an
   `order.shipped` event is eventually received for that reference.

---

### User Story 5 - Automated Invoice Dispatch on Shipment (Priority: P1)

The system automatically dispatches the invoice to the customer the moment **both**
conditions are true simultaneously:
1. The order's status is *Shipped*.
2. A PDF invoice has been successfully uploaded for that order.

Dispatch can be triggered from either direction: transitioning to *Shipped* when an
invoice is already present, or uploading an invoice when the order is already *Shipped*.
Dispatch is recorded by setting a dispatch timestamp; no physical file delivery occurs
in this release.

**Why this priority**: This is the central cross-service business rule: timely, automatic,
and traceable invoice dispatch is the primary customer-facing outcome of the entire system.

**Independent Test**: Dispatch can be verified by (a) creating an order, uploading an
invoice, then transitioning to Shipped and confirming the dispatch timestamp is set; and
(b) transitioning to Shipped first, then uploading the invoice and confirming the dispatch
timestamp is set immediately.

**Acceptance Scenarios**:

1. **Given** an order transitions to *Shipped* AND a PDF invoice is already present for
   that order, **When** the transition completes, **Then** the system automatically
   records a dispatch timestamp on the invoice.
2. **Given** an order is already in *Shipped* state AND a seller uploads a PDF invoice
   for that order, **When** the upload completes, **Then** the system automatically
   records a dispatch timestamp on the invoice immediately.
3. **Given** an order transitions to *Shipped* but no invoice has been uploaded yet,
   **When** the transition completes, **Then** no dispatch occurs and the invoice
   remains in a pending state awaiting the upload.
4. **Given** a PDF invoice is uploaded for an order that is not yet *Shipped*,
   **When** the upload completes, **Then** no dispatch occurs and the invoice
   awaits the order reaching *Shipped*.
5. **Given** an invoice has already been dispatched for an order, **When** any duplicate
   event or re-upload attempt triggers the dispatch logic, **Then** the dispatch timestamp
   is NOT overwritten and no duplicate dispatch occurs (idempotency).

---

### Edge Cases

- What happens when the Invoice Service is temporarily unavailable when an `order.shipped`
  event is published? (Assumed: the event is retained in the broker queue and retried;
  Dead Letter Queue captures unprocessable messages after exhausting retries.)
- What happens if two concurrent requests attempt to transition the same order
  simultaneously? (Assumed: the system serialises state changes using atomic writes and
  returns a conflict error for the losing request.)
- What happens if a seller uploads a second PDF for the same order? (Assumed: only one
  invoice per order is permitted; a second upload is rejected with a conflict error.)

## Requirements

### Functional Requirements

- **FR-001**: The system MUST accept order creation requests containing: product reference,
  quantity (≥ 1), unit price (> 0), customer reference, and seller reference.
- **FR-002**: Each order MUST cover exactly one product (single-product constraint for
  this release).
- **FR-003**: The system MUST assign each order a unique identifier and initialise its
  status to *Created* upon intake.
- **FR-004**: The system MUST allow retrieval of all orders by seller reference, returning
  each order's ID, product reference, quantity, unit price, customer reference, and current
  status.
- **FR-005**: The system MUST allow retrieval of a single order's full details by order ID.
- **FR-006**: The system MUST enforce the following valid state transitions exclusively:
  Created → Accepted, Created → Rejected, Accepted → Rejected,
  Accepted → Shipping in progress, Shipping in progress → Shipped.
- **FR-007**: The system MUST reject any state transition not listed in FR-006 with a
  descriptive error.
- **FR-008**: The Order Service MUST emit a domain event on every successful state
  transition containing: order ID, previous status, new status, and timestamp.
- **FR-009**: The Invoice Service MUST allow sellers to upload exactly one PDF invoice
  document per order, associating it with the order reference.
- **FR-010**: The Invoice Service MUST reject non-PDF uploads with a validation error.
- **FR-011**: The Invoice Service treats `order_id` as an opaque reference string. It
  does NOT validate order existence against the Orders Service (no synchronous cross-service
  calls). An invoice record is created for any provided `order_id`; dispatch logic activates
  only when an `order.shipped` event is received for that reference.
- **FR-012**: The Invoice Service MUST reject duplicate invoice uploads for an order that
  already has an invoice on record.
- **FR-013**: The system MUST automatically record a dispatch timestamp on an invoice when
  both conditions hold: the associated order status is *Shipped* AND an invoice document
  is present. This MUST trigger regardless of which condition is satisfied last.
- **FR-014**: Invoice dispatch MUST be idempotent — once a dispatch timestamp is set, it
  MUST NOT be overwritten by subsequent events or uploads.
- **FR-015**: The Invoice Service MUST allow retrieval of an invoice by order reference,
  returning the invoice ID, order reference, and dispatch timestamp (if dispatched).

### Key Entities

- **Order**: Represents a customer's single-product purchase assigned to a seller.
  Attributes: order ID, product reference, quantity, unit price, customer reference,
  seller reference, status, created-at, updated-at.
- **Invoice**: A seller-provided PDF billing document linked to an order.
  Attributes: invoice ID, order reference, PDF document payload, dispatch timestamp
  (null until dispatched), created-at.

## Success Criteria

### Measurable Outcomes

- **SC-001**: The platform can intake an order and receive a confirmed order ID within
  1 second under normal operating conditions.
- **SC-002**: 100% of invalid state transitions are rejected with a descriptive error —
  zero silent failures or incorrect status writes.
- **SC-003**: A seller can view their full order list and any individual order detail
  within 1 second under normal operating conditions.
- **SC-004**: An invoice is automatically dispatched (dispatch timestamp recorded) within
  5 seconds of both conditions being met (order *Shipped* + invoice present).
- **SC-005**: The duplicate-dispatch rate is 0% — no invoice ever receives more than one
  dispatch timestamp, even under replayed or concurrent events.
- **SC-006**: 100% of PDF invoice uploads are validated for format; non-PDF files are
  rejected before storage.

## Assumptions

- Each order covers exactly one product (multi-product basket orders are out of scope
  for this release).
- Order intake originates from the platform on behalf of the customer; customers do not
  call the Order Service API directly.
- Product catalogue management (creation, search, pricing) is out of scope; product
  details are supplied as references at order creation time.
- Customer profile management is out of scope; the customer reference is an opaque ID
  supplied by the caller.
- Physical payment processing is out of scope; payment is assumed complete before order
  intake.
- Invoice dispatch in this release means recording a dispatch timestamp only; no file
  is physically emailed or transmitted to the customer.
- Only one invoice document per order is permitted; re-uploading is not supported.
- Authentication and authorisation are out of scope per the project constitution; seller
  and customer references are passed as request context without enforcement.
- The system comprises exactly two backend services: (1) **Order Service** — owns the
  order lifecycle and state machine; (2) **Invoice Service** — owns invoice storage
  and dispatch.
- The Invoice Service maintains a local projection of order status by consuming order
  domain events; it does not make synchronous HTTP calls to the Order Service.
- Services communicate exclusively via asynchronous domain events for event-driven flows.
- Shopping cart management, checkout UI, and multi-product order generation are
  out of scope.

