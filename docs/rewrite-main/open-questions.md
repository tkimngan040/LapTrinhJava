# ScentStation Rewrite — Open Questions, Resolved Contradictions & Deferrals

This document tracks every schema/API discrepancy, retired legacy behavior, and deliberate scope deferral identified before deleting the legacy backend/frontend code.

---

## 1. Retired Legacy Review & Refund Endpoints (Resolved)
- **Discrepancy:** The legacy codebase had two parallel review/refund APIs:
  - **Legacy (`ReviewController`):** `POST /api/review/orders/{id}/resolve` and `POST /api/review/orders/{id}/refund` (backed by `payment_refunds` and synchronous/legacy audit).
  - **Canonical (`OrderReviewController` + `RefundController`):** `GET /api/review/orders`, `POST /api/orders/{id}/review`, `POST /api/orders/{id}/refunds`, `GET /api/refunds`, `GET /api/refunds/{id}`, `POST /api/refunds/{id}/retry`, `POST /api/refunds/webhook`.
- **Decision:** Permanently **retire** `POST /api/review/orders/{id}/resolve` and `POST /api/review/orders/{id}/refund`. The rewrite implements **only** the canonical review & refund workflow (durable queue, provider HMAC callback, `order_reviews` + `refunds` + `refund_dispatches`). `GET /api/review/orders` is retained as the canonical queue read endpoint.

## 2. `ProductStatus` Enum Mismatch (`DISCONTINUED` vs. Legacy Frontend `DRAFT`) (Resolved)
- **Discrepancy:** PostgreSQL `V1__core.sql` (`ck_product_status`) and the backend `ProductStatus` enum strictly enforce `ACTIVE | INACTIVE | DISCONTINUED`. Legacy frontend screens previously referenced `DRAFT`.
- **Decision:** Canonical `ProductStatus` is **`ACTIVE | INACTIVE | DISCONTINUED`**. All new backend DTOs, OpenAPI schemas, and rewritten frontend components MUST use `DISCONTINUED` and never `DRAFT`.

## 3. Legacy Database Tables Excluded From Rewrite Entities (Resolved)
- **Tables:** `audit_logs_legacy` and `payment_refunds` remain in PostgreSQL because Flyway migrations `V1`–`V7` are immutable.
- **Decision:** Neither table may be mapped to a JPA entity, repository, or service in the rewrite. All audit writes go strictly to `audit_logs` (immutable trigger-protected), and all refund records go strictly to `refunds` / `refund_dispatches`.

## 4. Schema Column Default Quirks in Immutable Migrations `V1`–`V7` (Implementation Note)
- **`inventory_batches.status`:** SQL column default is `'AVAILABLE'`, while `ck_batch_status` requires `('ACTIVE', 'DEPLETED', 'EXPIRED', 'QUARANTINED')`. The `InventoryBatch` entity MUST always initialize `status = BatchStatus.ACTIVE` explicitly before insert.
- **`maintenance_tickets.priority`:** SQL column default is `'MEDIUM'`, while `ck_ticket_priority` requires `('LOW', 'NORMAL', 'HIGH', 'CRITICAL')`. The `MaintenanceTicket` entity MUST always initialize `priority = TicketPriority.NORMAL` explicitly before insert.
- **`refunds.amount` vs. `orders.price_snapshot` / `payments.amount`:** `orders.price_snapshot` and `payments.amount` are `numeric(12,2)` (mapped to `BigDecimal`), whereas `refunds.amount` and `simulated_refund_requests.amount` are `bigint` (integer VND). Conversion between `BigDecimal` (exact integer VND) and `long` must validate zero fractional scale (`stripTrailingZeros().scale() <= 0`) to prevent rounding discrepancies.

## 5. Server-Side Dashboard & Reporting APIs (Deferred to Group 5)
- **Gap:** The MVP API baseline covers operational CRUD, kiosk ordering, inventory, alerts, maintenance, review/refunds, and audit search, but does **not** include dedicated server-side aggregation/reporting endpoints (e.g., revenue summaries, dispensing volume analytics, SLA/uptime reports, CSV/PDF exports).
- **Decision:** Deferred to **Group 5 (Analytics & Reporting)**. Frontend dashboards in Groups 1–4 will compose summary cards from existing operational list endpoints (`GET /api/machines`, `GET /api/alerts`, `GET /api/review/orders`, `GET /api/maintenance/tickets`).

## 6. Local MQTT Broker Non-TLS Development Note
- **Gap:** Production IoT communication requires MQTT over TLS (MQTTS) with client certificates or broker ACLs. Local development uses an unencrypted Mosquitto broker (`tcp://localhost:1883`) for simulator convenience.
- **Decision:** Local dev/test profiles may use non-TLS MQTT (`tcp://localhost:1883`) while enforcing HMAC-SHA256 command payload signing (`CommandSigner`). TLS/MQTTS broker configuration and certificate provisioning remain a deployment/production hardening requirement.

## 7. Dev-Only Payment & Refund Simulator Endpoints Restricted to Dev/Test Profiles
- **Endpoints:** `POST /api/dev/refunds/{id}/simulate` (and any `FAKEPAY` payment helper/simulator beans).
- **Decision:** Strictly gated behind `@ConditionalOnProperty(name = "scentstation.payment.fake-provider-enabled", havingValue = "true")` and/or `@Profile({"dev", "test"})`. In production profiles (`fake-provider-enabled=false`), these controllers and adapters MUST NOT be registered as Spring beans.

## 8. Deferred Tables Present in Schema (`maintenance_tasks`, `notifications`, `incidents`)
- **Status:** Tables exist from `V4__ops.sql`, but configurable maintenance checklists (`maintenance_tasks`), external/in-app notification delivery (`notifications`), and multi-alert incident grouping (`incidents`) are outside the core MVP workflow.
- **Decision:** Keep schema intact; defer REST endpoints and UI workflows for these three tables until post-MVP iterations.
