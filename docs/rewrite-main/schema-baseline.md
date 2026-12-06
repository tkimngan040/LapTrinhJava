# ScentStation Rewrite — Schema Baseline

- **Verified Date:** 2026-12-06
- **Base Commit:** `4fe43e59a3aeaceb2e7d1e2a505fd82ce7e25642`
- **Database Engine:** PostgreSQL 16
- **Verification Database:** `scentstation_rewrite_verify` (created empty, migrations applied in order)
- **Migration Files (`backend/src/main/resources/db/migration/`):**
  1. `V1__core.sql`
  2. `V2__transaction.sql`
  3. `V3__refunds_and_audit.sql`
  4. `V4__ops.sql`
  5. `V5__seed.sql`
  6. `V6__align_schema_with_entities.sql`
  7. `V7__audit_trail_and_refund_workflow.sql`

> **Rewrite Rule:** Flyway migrations `V1`–`V7` are **immutable**. Any schema change required during or after the rewrite MUST be introduced as `V8__*.sql` or higher.

## Reproducing From an Empty PostgreSQL 16 Database

```powershell
# 1. Start PostgreSQL 16 (example using Docker)
docker compose up -d postgres

# 2. Create an empty verification database
docker exec -i scentstation-postgres psql -U postgres -c "DROP DATABASE IF EXISTS scentstation_rewrite_verify;"
docker exec -i scentstation-postgres psql -U postgres -c "CREATE DATABASE scentstation_rewrite_verify;"

# 3. Apply migrations V1 through V7 in order
$migrations = @(
  "V1__core.sql",
  "V2__transaction.sql",
  "V3__refunds_and_audit.sql",
  "V4__ops.sql",
  "V5__seed.sql",
  "V6__align_schema_with_entities.sql",
  "V7__audit_trail_and_refund_workflow.sql"
)
foreach ($m in $migrations) {
  Get-Content "backend/src/main/resources/db/migration/$m" -Raw |
    docker exec -i scentstation-postgres psql -U postgres -d scentstation_rewrite_verify -v ON_ERROR_STOP=1
}
```

## Table Inventory Summary

- **Total Tables in `public` Schema:** 29
- **Active Tables (27):** `brands`, `locations`, `roles`, `users`, `user_roles`, `products`, `machines`, `machine_slots`, `inventory_batches`, `inventory_bottles`, `inventory_movements`, `orders`, `order_status_events`, `order_reviews`, `payments`, `refunds`, `refund_dispatches`, `simulated_refund_requests`, `dispense_commands`, `telemetry_readings`, `device_events`, `incidents`, `alerts`, `maintenance_tickets`, `maintenance_tasks`, `notifications`, `audit_logs`.
- **Legacy / Excluded Tables (2):**
  - `audit_logs_legacy` — Superseded by `audit_logs` in `V7__audit_trail_and_refund_workflow.sql`. **MUST NOT** be mapped to a new JPA entity or repository.
  - `payment_refunds` — Superseded by `refunds` + `refund_dispatches` in `V7__audit_trail_and_refund_workflow.sql`. **MUST NOT** be mapped to a new JPA entity or repository.

---

## Active Tables (27)

### 1. `brands`
- **Mapped Java Entity / Repository:** `Brand` / `BrandRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `brand_id` | `bigint` (`int8`) | NO | `nextval('brands_brand_id_seq'::regclass)` |
| `name` | `varchar(120)` | NO | — |
| `logo_url` | `varchar(400)` | YES | — |
| `description` | `text` | YES | — |
| `status` | `varchar(20)` | NO | `'ACTIVE'::character varying` |
| `created_at` | `timestamptz` | NO | — |

- **Primary Key:** `brands_pkey (brand_id)`
- **Foreign Keys:** None
- **Unique Constraints:** `uq_brand_name UNIQUE (name)`
- **Check Constraints:** `ck_brand_status`: `status IN ('ACTIVE', 'SUSPENDED')`
- **Indexes:** `brands_pkey` (UNIQUE), `uq_brand_name` (UNIQUE)
- **Triggers:** None

---

### 2. `locations`
- **Mapped Java Entity / Repository:** `Location` / `LocationRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `location_id` | `bigint` (`int8`) | NO | `nextval('locations_location_id_seq'::regclass)` |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `name` | `varchar(160)` | NO | — |
| `address` | `text` | YES | — |
| `status` | `varchar(20)` | NO | `'ACTIVE'::character varying` |

- **Primary Key:** `locations_pkey (location_id)`
- **Foreign Keys:** `locations_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
- **Unique Constraints:** None
- **Check Constraints:** `ck_location_status`: `status IN ('ACTIVE', 'INACTIVE')`
- **Indexes:** `locations_pkey` (UNIQUE), `ix_locations_brand (brand_id)`
- **Triggers:** None

---

### 3. `roles`
- **Mapped Java Entity / Repository:** `Role` / `RoleRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `role_id` | `bigint` (`int8`) | NO | `nextval('roles_role_id_seq'::regclass)` |
| `role_name` | `varchar(40)` | NO | — |
| `description` | `varchar(200)` | YES | — |

- **Primary Key:** `roles_pkey (role_id)`
- **Foreign Keys:** None
- **Unique Constraints:** `uq_role_name UNIQUE (role_name)`
- **Check Constraints:** None
- **Indexes:** `roles_pkey` (UNIQUE), `uq_role_name` (UNIQUE)
- **Triggers:** None

---

### 4. `users`
- **Mapped Java Entity / Repository:** `User` / `UserRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `user_id` | `bigint` (`int8`) | NO | `nextval('users_user_id_seq'::regclass)` |
| `brand_id` | `bigint` (`int8`) | YES | — |
| `email` | `varchar(160)` | NO | — |
| `password_hash` | `varchar(100)` | NO | — |
| `full_name` | `varchar(120)` | NO | — |
| `status` | `varchar(20)` | NO | `'ACTIVE'::character varying` |
| `token_version` | `integer` (`int4`) | NO | `0` |
| `created_at` | `timestamptz` | NO | — |

- **Primary Key:** `users_pkey (user_id)`
- **Foreign Keys:** `users_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
- **Unique Constraints:** `uq_user_email UNIQUE (email)`
- **Check Constraints:** `ck_user_status`: `status IN ('ACTIVE', 'LOCKED', 'DISABLED')`
- **Indexes:** `users_pkey` (UNIQUE), `uq_user_email` (UNIQUE), `ix_users_brand (brand_id)`
- **Triggers:** None

---

### 5. `user_roles`
- **Mapped Java Entity / Repository:** Join table mapped via `User.roles` (`@ManyToMany` / `@JoinTable`)

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `user_id` | `bigint` (`int8`) | NO | — |
| `role_id` | `bigint` (`int8`) | NO | — |
| `assigned_at` | `timestamptz` | NO | `now()` |

- **Primary Key:** `user_roles_pkey (user_id, role_id)`
- **Foreign Keys:**
  - `user_roles_user_id_fkey`: `(user_id) REFERENCES users(user_id) ON DELETE CASCADE`
  - `user_roles_role_id_fkey`: `(role_id) REFERENCES roles(role_id)`
- **Unique Constraints:** None (covered by composite PK)
- **Check Constraints:** None
- **Indexes:** `user_roles_pkey` (UNIQUE)
- **Triggers:** None

---

### 6. `products`
- **Mapped Java Entity / Repository:** `Product` / `ProductRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `product_id` | `bigint` (`int8`) | NO | `nextval('products_product_id_seq'::regclass)` |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `name` | `varchar(160)` | NO | — |
| `description` | `text` | YES | — |
| `image_url` | `varchar(400)` | YES | — |
| `fragrance_notes` | `varchar(300)` | YES | — |
| `price_per_spray` | `numeric(12,2)` | NO | — |
| `status` | `varchar(20)` | NO | `'ACTIVE'::character varying` |

- **Primary Key:** `products_pkey (product_id)`
- **Foreign Keys:** `products_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
- **Unique Constraints:** None
- **Check Constraints:**
  - `ck_product_price`: `price_per_spray >= 0`
  - `ck_product_status`: `status IN ('ACTIVE', 'INACTIVE', 'DISCONTINUED')`
- **Indexes:** `products_pkey` (UNIQUE), `ix_products_brand (brand_id)`
- **Triggers:** None

---

### 7. `machines`
- **Mapped Java Entity / Repository:** `Machine` / `MachineRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `machine_id` | `bigint` (`int8`) | NO | `nextval('machines_machine_id_seq'::regclass)` |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `location_id` | `bigint` (`int8`) | YES | — |
| `serial_number` | `varchar(60)` | NO | — |
| `device_id` | `varchar(60)` | NO | — |
| `firmware_version` | `varchar(40)` | YES | — |
| `connectivity_status` | `varchar(20)` | NO | `'OFFLINE'::character varying` |
| `operating_status` | `varchar(20)` | NO | `'ACTIVE'::character varying` |
| `last_seen_at` | `timestamptz` | YES | — |
| `created_at` | `timestamptz` | NO | `now()` |
| `config_version` | `varchar(60)` | YES | — |

- **Primary Key:** `machines_pkey (machine_id)`
- **Foreign Keys:**
  - `machines_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `machines_location_id_fkey`: `(location_id) REFERENCES locations(location_id)`
- **Unique Constraints:**
  - `uq_machine_device_identity UNIQUE (device_id)`
  - `uq_machine_serial UNIQUE (serial_number)`
- **Check Constraints:**
  - `ck_machine_connection`: `connectivity_status IN ('ONLINE', 'UNSTABLE', 'OFFLINE')`
  - `ck_machine_operating`: `operating_status IN ('ACTIVE', 'MAINTENANCE', 'DISABLED', 'ERROR')`
- **Indexes:** `machines_pkey` (UNIQUE), `uq_machine_device_identity` (UNIQUE), `uq_machine_serial` (UNIQUE), `ix_machines_brand (brand_id)`
- **Triggers:** None

---

### 8. `machine_slots`
- **Mapped Java Entity / Repository:** `MachineSlot` / `MachineSlotRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `slot_id` | `bigint` (`int8`) | NO | `nextval('machine_slots_slot_id_seq'::regclass)` |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `machine_id` | `bigint` (`int8`) | NO | — |
| `product_id` | `bigint` (`int8`) | YES | — |
| `slot_number` | `integer` (`int4`) | NO | — |
| `price` | `numeric(12,2)` | YES | — |
| `low_stock_threshold` | `numeric(10,2)` | NO | `10` |
| `spray_duration_ms` | `integer` (`int4`) | NO | `800` |
| `status` | `varchar(20)` | NO | `'EMPTY'::character varying` |

- **Primary Key:** `machine_slots_pkey (slot_id)`
- **Foreign Keys:**
  - `machine_slots_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `machine_slots_machine_id_fkey`: `(machine_id) REFERENCES machines(machine_id) ON DELETE CASCADE`
  - `machine_slots_product_id_fkey`: `(product_id) REFERENCES products(product_id)`
- **Unique Constraints / Unique Indexes:** `uq_slot_number_per_machine UNIQUE (machine_id, slot_number)`
- **Check Constraints:**
  - `ck_slot_duration`: `spray_duration_ms >= 1`
  - `ck_slot_number`: `slot_number >= 1`
  - `ck_slot_price`: `price IS NULL OR price >= 0`
  - `ck_slot_status`: `status IN ('AVAILABLE', 'EMPTY', 'LOW', 'DISABLED')`
- **Indexes:** `machine_slots_pkey` (UNIQUE), `uq_slot_number_per_machine` (UNIQUE), `ix_slots_machine (machine_id)`
- **Triggers:** None

---

### 9. `inventory_batches`
- **Mapped Java Entity / Repository:** `InventoryBatch` / `InventoryBatchRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `batch_id` | `bigint` (`int8`) | NO | `nextval('inventory_batches_batch_id_seq'::regclass)` |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `product_id` | `bigint` (`int8`) | NO | — |
| `batch_number` | `varchar(80)` | NO | — |
| `quantity` | `integer` (`int4`) | NO | — |
| `received_at` | `timestamptz` | YES | — |
| `expiry_date` | `date` | YES | — |
| `status` | `varchar(20)` | NO | `'AVAILABLE'::character varying` *(note: check constraint enforces `ACTIVE`/`DEPLETED`/`EXPIRED`/`QUARANTINED`; always set status explicitly on insert)* |
| `received_date` | `date` | NO | — |

- **Primary Key:** `inventory_batches_pkey (batch_id)`
- **Foreign Keys:**
  - `inventory_batches_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `inventory_batches_product_id_fkey`: `(product_id) REFERENCES products(product_id)`
- **Unique Constraints:** `uq_batch_number_per_brand UNIQUE (brand_id, batch_number)`
- **Check Constraints:**
  - `ck_batch_quantity`: `quantity > 0`
  - `ck_batch_status`: `status IN ('ACTIVE', 'DEPLETED', 'EXPIRED', 'QUARANTINED')`
- **Indexes:** `inventory_batches_pkey` (UNIQUE), `uq_batch_number_per_brand` (UNIQUE), `ix_batches_brand (brand_id)`
- **Triggers:** None

---

### 10. `inventory_bottles`
- **Mapped Java Entity / Repository:** `InventoryBottle` / `InventoryBottleRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `bottle_id` | `bigint` (`int8`) | NO | `nextval('inventory_bottles_bottle_id_seq'::regclass)` |
| `brand_id` | `bigint` (`int8`) | YES | — |
| `batch_id` | `bigint` (`int8`) | YES | — |
| `slot_id` | `bigint` (`int8`) | YES | — |
| `bottle_code` | `varchar(80)` | NO | — |
| `initial_quantity_ml` | `integer` (`int4`) | NO | — |
| `remaining_quantity_ml` | `integer` (`int4`) | NO | — |
| `status` | `varchar(20)` | NO | `'AVAILABLE'::character varying` |
| `installed_at` | `timestamptz` | YES | — |
| `removed_at` | `timestamptz` | YES | — |
| `product_id` | `bigint` (`int8`) | YES | — |

- **Primary Key:** `inventory_bottles_pkey (bottle_id)`
- **Foreign Keys:**
  - `inventory_bottles_batch_id_fkey`: `(batch_id) REFERENCES inventory_batches(batch_id)`
  - `inventory_bottles_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `inventory_bottles_product_id_fkey`: `(product_id) REFERENCES products(product_id)`
  - `inventory_bottles_slot_id_fkey`: `(slot_id) REFERENCES machine_slots(slot_id)`
- **Unique Constraints:** `uq_bottle_code UNIQUE (bottle_code)`
- **Check Constraints:**
  - `ck_bottle_initial`: `initial_quantity_ml > 0`
  - `ck_bottle_remaining`: `remaining_quantity_ml >= 0`
  - `ck_bottle_status`: `status IN ('AVAILABLE', 'INSTALLED', 'NEARLY_EMPTY', 'EMPTY', 'DAMAGED', 'EXPIRED')`
- **Indexes:**
  - `inventory_bottles_pkey` (UNIQUE)
  - `uq_bottle_code` (UNIQUE)
  - `uq_bottle_active_slot` (UNIQUE partial): `(slot_id) WHERE slot_id IS NOT NULL AND status = 'INSTALLED'`
  - `uq_bottle_active_slot_v6` (UNIQUE partial): `(slot_id) WHERE slot_id IS NOT NULL`
  - `ix_bottles_batch (batch_id)`
  - `ix_bottles_brand (brand_id)`
  - `ix_bottles_product (product_id)`
- **Triggers:** None

---

### 11. `inventory_movements`
- **Mapped Java Entity / Repository:** `InventoryMovement` / `InventoryMovementRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `movement_id` | `bigint` (`int8`) | NO | `nextval('inventory_movements_movement_id_seq'::regclass)` |
| `brand_id` | `bigint` (`int8`) | YES | — |
| `bottle_id` | `bigint` (`int8`) | NO | — |
| `performed_by` | `bigint` (`int8`) | YES | — |
| `command_id` | `bigint` (`int8`) | YES | — |
| `movement_type` | `varchar(20)` | NO | — |
| `quantity_ml` | `integer` (`int4`) | NO | — |
| `quantity_before_ml` | `integer` (`int4`) | YES | — |
| `quantity_after_ml` | `integer` (`int4`) | YES | — |
| `reason` | `varchar(300)` | YES | — |
| `created_at` | `timestamptz` | NO | `now()` |
| `machine_id` | `bigint` (`int8`) | YES | — |
| `slot_id` | `bigint` (`int8`) | YES | — |
| `previous_bottle_id` | `bigint` (`int8`) | YES | — |
| `new_bottle_id` | `bigint` (`int8`) | YES | — |

- **Primary Key:** `inventory_movements_pkey (movement_id)`
- **Foreign Keys:**
  - `inventory_movements_bottle_id_fkey`: `(bottle_id) REFERENCES inventory_bottles(bottle_id)`
  - `inventory_movements_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `inventory_movements_command_id_fkey`: `(command_id) REFERENCES dispense_commands(command_id)`
  - `inventory_movements_machine_id_fkey`: `(machine_id) REFERENCES machines(machine_id)`
  - `inventory_movements_new_bottle_id_fkey`: `(new_bottle_id) REFERENCES inventory_bottles(bottle_id)`
  - `inventory_movements_previous_bottle_id_fkey`: `(previous_bottle_id) REFERENCES inventory_bottles(bottle_id)`
  - `inventory_movements_slot_id_fkey`: `(slot_id) REFERENCES machine_slots(slot_id)`
  - `inventory_movements_user_id_fkey`: `(performed_by) REFERENCES users(user_id)`
- **Unique Constraints:** None
- **Check Constraints:**
  - `ck_adjustment_reason`: `movement_type <> 'ADJUST' OR (reason IS NOT NULL AND length(btrim(reason)) > 0)`
  - `ck_movement_adjust_reason`: `movement_type <> 'ADJUST' OR (reason IS NOT NULL AND btrim(reason) <> '')`
  - `ck_movement_after_nonneg`: `quantity_after_ml >= 0`
  - `ck_movement_arithmetic`: `quantity_after_ml = quantity_before_ml + quantity_ml`
  - `ck_movement_type`: `movement_type IN ('INSTALL', 'REFILL', 'REMOVE', 'DISPENSE', 'DIAGNOSTIC', 'ADJUST', 'DISPOSE')`
- **Indexes:**
  - `inventory_movements_pkey` (UNIQUE)
  - `uq_inventory_command_consumption` (UNIQUE partial): `(command_id) WHERE command_id IS NOT NULL AND movement_type IN ('DISPENSE', 'DIAGNOSTIC')`
  - `ix_movements_bottle (bottle_id)`
  - `ix_movements_brand (brand_id)`
  - `ix_movements_command (command_id)`
- **Triggers:** None

---

### 12. `orders`
- **Mapped Java Entity / Repository:** `Order` / `OrderRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `order_id` | `bigint` (`int8`) | NO | `nextval('orders_order_id_seq'::regclass)` |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `machine_id` | `bigint` (`int8`) | NO | — |
| `slot_id` | `bigint` (`int8`) | NO | — |
| `product_id` | `bigint` (`int8`) | NO | — |
| `status` | `varchar(20)` | NO | — |
| `price_snapshot` | `numeric(12,2)` | NO | — |
| `currency` | `varchar(3)` | NO | `'VND'::character varying` |
| `payment_ref` | `varchar(80)` | NO | — |
| `expires_at` | `timestamptz` | NO | — |
| `failure_reason` | `varchar(200)` | YES | — |
| `review_note` | `varchar(400)` | YES | — |
| `created_at` | `timestamptz` | NO | — |

- **Primary Key:** `orders_pkey (order_id)`
- **Foreign Keys:**
  - `orders_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `orders_machine_id_fkey`: `(machine_id) REFERENCES machines(machine_id)`
  - `orders_product_id_fkey`: `(product_id) REFERENCES products(product_id)`
  - `orders_slot_id_fkey`: `(slot_id) REFERENCES machine_slots(slot_id)`
- **Unique Constraints:** `uq_order_payment_ref UNIQUE (payment_ref)`
- **Check Constraints:**
  - `ck_order_price`: `price_snapshot >= 0`
  - `ck_order_status`: `status IN ('PENDING', 'PAID', 'DISPENSING', 'DISPENSED', 'FAILED', 'UNCERTAIN', 'CANCELLED', 'EXPIRED', 'REFUNDED')`
- **Indexes:**
  - `orders_pkey` (UNIQUE)
  - `uq_order_payment_ref` (UNIQUE)
  - `ix_orders_brand_created (brand_id, created_at DESC)`
  - `ix_orders_machine (machine_id)`
  - `ix_orders_status (status)`
- **Triggers:**
  - `orders_status_history`: `AFTER INSERT OR UPDATE` -> `EXECUTE FUNCTION append_order_status_event()`

---

### 13. `order_status_events`
- **Mapped Java Entity / Repository:** `OrderStatusEvent` / `OrderStatusEventRepository` (append-only, populated by `orders_status_history` trigger)

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `id` | `bigint` (`int8`) | NO | `nextval('order_status_events_id_seq'::regclass)` |
| `order_id` | `bigint` (`int8`) | NO | — |
| `previous_status` | `varchar(20)` | YES | — |
| `status` | `varchar(20)` | NO | — |
| `occurred_at` | `timestamptz` | NO | `clock_timestamp()` |

- **Primary Key:** `order_status_events_pkey (id)`
- **Foreign Keys:** None (intentionally decoupled historical ledger)
- **Unique Constraints:** None
- **Check Constraints:** None
- **Indexes:** `order_status_events_pkey` (UNIQUE)
- **Triggers:**
  - `order_status_events_immutable`: `BEFORE UPDATE OR DELETE` -> `EXECUTE FUNCTION reject_audit_mutation()`

---

### 14. `order_reviews`
- **Mapped Java Entity / Repository:** `OrderReview` / `OrderReviewRepository` (append-only)

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `id` | `bigint` (`int8`) | NO | `nextval('order_reviews_id_seq'::regclass)` |
| `order_id` | `bigint` (`int8`) | NO | — |
| `reviewed_by` | `bigint` (`int8`) | NO | — |
| `decision` | `varchar(20)` | NO | — |
| `evidence` | `varchar(1000)` | NO | — |
| `note` | `varchar(400)` | NO | — |
| `reviewed_at` | `timestamptz` | NO | `clock_timestamp()` |

- **Primary Key:** `order_reviews_pkey (id)`
- **Foreign Keys:**
  - `order_reviews_order_id_fkey`: `(order_id) REFERENCES orders(order_id)`
  - `order_reviews_reviewed_by_fkey`: `(reviewed_by) REFERENCES users(user_id)`
- **Unique Constraints:** `order_reviews_order_id_key UNIQUE (order_id)`
- **Check Constraints:**
  - `order_reviews_decision_check`: `decision IN ('DISPENSED', 'FAILED')`
  - `order_reviews_evidence_check`: `length(btrim(evidence)) > 0`
  - `order_reviews_note_check`: `length(btrim(note)) > 0`
- **Indexes:** `order_reviews_pkey` (UNIQUE), `order_reviews_order_id_key` (UNIQUE)
- **Triggers:**
  - `order_reviews_immutable`: `BEFORE UPDATE OR DELETE` -> `EXECUTE FUNCTION reject_audit_mutation()`

---

### 15. `payments`
- **Mapped Java Entity / Repository:** `Payment` / `PaymentRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `payment_id` | `bigint` (`int8`) | NO | `nextval('payments_payment_id_seq'::regclass)` |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `order_id` | `bigint` (`int8`) | NO | — |
| `provider_reference` | `varchar(120)` | NO | — |
| `payment_method` | `varchar(40)` | NO | — |
| `amount` | `numeric(12,2)` | NO | — |
| `currency` | `varchar(3)` | NO | `'VND'::character varying` |
| `status` | `varchar(20)` | NO | — |
| `paid_at` | `timestamptz` | YES | — |
| `created_at` | `timestamptz` | NO | — |

- **Primary Key:** `payments_pkey (payment_id)`
- **Foreign Keys:**
  - `payments_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `payments_order_id_fkey`: `(order_id) REFERENCES orders(order_id)`
- **Unique Constraints / Unique Indexes:** `uq_payment_provider_ref UNIQUE (provider_reference)`
- **Check Constraints:**
  - `ck_payment_amount`: `amount >= 0`
  - `ck_payment_status`: `status IN ('SUCCEEDED', 'FAILED', 'REFUNDED')`
- **Indexes:**
  - `payments_pkey` (UNIQUE)
  - `uq_payment_provider_ref` (UNIQUE)
  - `ix_payments_brand (brand_id)`
  - `ix_payments_order (order_id)`
- **Triggers:** None

---

### 16. `refunds`
- **Mapped Java Entity / Repository:** `Refund` / `RefundRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `id` | `bigint` (`int8`) | NO | `nextval('refunds_id_seq'::regclass)` |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `order_id` | `bigint` (`int8`) | NO | — |
| `payment_id` | `bigint` (`int8`) | NO | — |
| `refund_reference` | `varchar(80)` | NO | — |
| `request_key` | `varchar(80)` | NO | — |
| `provider` | `varchar(40)` | NO | — |
| `amount` | `bigint` (`int8`) | NO | — |
| `currency` | `varchar(3)` | NO | — |
| `status` | `varchar(20)` | NO | — |
| `reason` | `varchar(1000)` | NO | — |
| `requested_by` | `bigint` (`int8`) | NO | — |
| `attempt` | `integer` (`int4`) | NO | `1` |
| `provider_reference` | `varchar(120)` | YES | — |
| `result_code` | `varchar(120)` | YES | — |
| `completed_at` | `timestamptz` | YES | — |
| `created_at` | `timestamptz` | NO | `clock_timestamp()` |
| `updated_at` | `timestamptz` | NO | `clock_timestamp()` |

- **Primary Key:** `refunds_pkey (id)`
- **Foreign Keys:**
  - `refunds_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `refunds_order_id_fkey`: `(order_id) REFERENCES orders(order_id)`
  - `refunds_payment_id_fkey`: `(payment_id) REFERENCES payments(payment_id)`
  - `refunds_requested_by_fkey`: `(requested_by) REFERENCES users(user_id)`
- **Unique Constraints:**
  - `refunds_brand_id_request_key_key UNIQUE (brand_id, request_key)`
  - `refunds_order_id_key UNIQUE (order_id)`
  - `refunds_payment_id_key UNIQUE (payment_id)`
  - `refunds_refund_reference_key UNIQUE (refund_reference)`
- **Check Constraints:**
  - `refunds_amount_check`: `amount > 0`
  - `refunds_attempt_check`: `attempt > 0`
  - `refunds_reason_check`: `length(btrim(reason)) > 0`
  - `refunds_status_check`: `status IN ('PENDING', 'SUCCEEDED', 'FAILED')`
- **Indexes:**
  - `refunds_pkey` (UNIQUE)
  - `refunds_brand_id_request_key_key` (UNIQUE)
  - `refunds_order_id_key` (UNIQUE)
  - `refunds_payment_id_key` (UNIQUE)
  - `refunds_refund_reference_key` (UNIQUE)
  - `ix_refunds_brand_time (brand_id, created_at DESC)`
- **Triggers:** None

---

### 17. `refund_dispatches`
- **Mapped Java Entity / Repository:** `RefundDispatch` / `RefundDispatchRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `id` | `bigint` (`int8`) | NO | `nextval('refund_dispatches_id_seq'::regclass)` |
| `refund_id` | `bigint` (`int8`) | NO | — |
| `attempt` | `integer` (`int4`) | NO | — |
| `status` | `varchar(20)` | NO | `'PENDING'::character varying` |
| `delivered_at` | `timestamptz` | YES | — |

- **Primary Key:** `refund_dispatches_pkey (id)`
- **Foreign Keys:** `refund_dispatches_refund_id_fkey`: `(refund_id) REFERENCES refunds(id)`
- **Unique Constraints:** `refund_dispatches_refund_id_attempt_key UNIQUE (refund_id, attempt)`
- **Check Constraints:** `refund_dispatches_status_check`: `status IN ('PENDING', 'DELIVERED')`
- **Indexes:** `refund_dispatches_pkey` (UNIQUE), `refund_dispatches_refund_id_attempt_key` (UNIQUE)
- **Triggers:** None

---

### 18. `simulated_refund_requests`
- **Mapped Java Entity / Repository:** `SimulatedRefundRequest` / `SimulatedRefundRequestRepository` (dev/test profile `FAKEPAY` adapter ledger)

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `refund_reference` | `varchar(80)` | NO | — |
| `attempt` | `integer` (`int4`) | NO | — |
| `provider` | `varchar(40)` | NO | — |
| `payment_reference` | `varchar(120)` | NO | — |
| `amount` | `bigint` (`int8`) | NO | — |
| `currency` | `varchar(3)` | NO | — |
| `status` | `varchar(20)` | NO | `'PENDING'::character varying` |
| `provider_reference` | `varchar(120)` | NO | — |
| `requested_at` | `timestamptz` | NO | `clock_timestamp()` |
| `completed_at` | `timestamptz` | YES | — |

- **Primary Key:** `simulated_refund_requests_pkey (refund_reference, attempt)`
- **Foreign Keys:** None (intentionally independent simulated provider ledger)
- **Unique Constraints:** `simulated_refund_requests_provider_reference_key UNIQUE (provider_reference)`
- **Check Constraints:** `simulated_refund_requests_status_check`: `status IN ('PENDING', 'SUCCEEDED', 'FAILED')`
- **Indexes:** `simulated_refund_requests_pkey` (UNIQUE), `simulated_refund_requests_provider_reference_key` (UNIQUE)
- **Triggers:** None

---

### 19. `dispense_commands`
- **Mapped Java Entity / Repository:** `DispenseCommand` / `DispenseCommandRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `command_id` | `bigint` (`int8`) | NO | `nextval('dispense_commands_command_id_seq'::regclass)` |
| `brand_id` | `bigint` (`int8`) | YES | — |
| `order_id` | `bigint` (`int8`) | YES | — |
| `slot_id` | `bigint` (`int8`) | NO | — |
| `command_reference` | `varchar(80)` | NO | `(gen_random_uuid())::text` |
| `idempotency_key` | `varchar(80)` | NO | — |
| `signature` | `varchar(120)` | NO | — |
| `status` | `varchar(20)` | NO | — |
| `expires_at` | `timestamptz` | NO | — |
| `acknowledged_at` | `timestamptz` | YES | — |
| `completed_at` | `timestamptz` | YES | — |
| `failure_reason` | `text` | YES | — |
| `inventory_applied` | `boolean` (`bool`) | NO | `false` |
| `created_at` | `timestamptz` | NO | `now()` |
| `machine_id` | `bigint` (`int8`) | YES | — |
| `dose_ml` | `integer` (`int4`) | NO | `1` |
| `spray_duration_ms` | `integer` (`int4`) | NO | `1000` |
| `issued_at` | `timestamptz` | YES | — |
| `result_code` | `varchar(120)` | YES | — |
| `purpose` | `varchar(20)` | NO | `'CUSTOMER'::character varying` |
| `requested_by` | `bigint` (`int8`) | YES | — |

- **Primary Key:** `dispense_commands_pkey (command_id)`
- **Foreign Keys:**
  - `dispense_commands_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `dispense_commands_machine_id_fkey`: `(machine_id) REFERENCES machines(machine_id)`
  - `dispense_commands_order_id_fkey`: `(order_id) REFERENCES orders(order_id)`
  - `dispense_commands_requested_by_fkey`: `(requested_by) REFERENCES users(user_id)`
  - `dispense_commands_slot_id_fkey`: `(slot_id) REFERENCES machine_slots(slot_id)`
- **Unique Constraints / Unique Indexes:**
  - `uq_command_reference UNIQUE (command_reference)`
  - `uq_command_idempotency UNIQUE (idempotency_key)`
  - `uq_command_active_order` (UNIQUE partial): `(order_id) WHERE status IN ('ISSUED', 'ACKNOWLEDGED')`
- **Check Constraints:**
  - `ck_command_purpose`: `purpose IN ('CUSTOMER', 'DIAGNOSTIC')`
  - `ck_command_order_scope`: `(purpose = 'CUSTOMER' AND order_id IS NOT NULL) OR (purpose = 'DIAGNOSTIC' AND order_id IS NULL AND requested_by IS NOT NULL)`
  - `ck_command_status`: `status IN ('ISSUED', 'ACKNOWLEDGED', 'REJECTED', 'SUCCEEDED', 'FAILED', 'TIMED_OUT')`
- **Indexes:**
  - `dispense_commands_pkey` (UNIQUE)
  - `uq_command_reference` (UNIQUE)
  - `uq_command_idempotency` (UNIQUE)
  - `uq_command_active_order` (UNIQUE partial)
  - `ix_commands_brand (brand_id)`
  - `ix_commands_order (order_id)`
  - `ix_commands_slot (slot_id)`
- **Triggers:** None

---

### 20. `telemetry_readings`
- **Mapped Java Entity / Repository:** `TelemetryReading` / `TelemetryReadingRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `reading_id` | `bigint` (`int8`) | NO | — *(application-assigned or identity; verify generator strategy in rewrite)* |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `machine_id` | `bigint` (`int8`) | NO | — |
| `slot_id` | `bigint` (`int8`) | YES | — |
| `reading_reference` | `varchar(255)` | NO | — |
| `weight_g` | `numeric(12,3)` | YES | — |
| `estimated_remaining` | `numeric(12,3)` | YES | — |
| `door_open` | `boolean` (`bool`) | YES | — |
| `leak_detected` | `boolean` (`bool`) | YES | — |
| `actuator_state` | `varchar(50)` | YES | — |
| `power_status` | `varchar(50)` | YES | — |
| `occurred_at` | `timestamptz` | NO | — |
| `received_at` | `timestamptz` | NO | `now()` |

- **Primary Key:** `telemetry_readings_pkey (reading_id)`
- **Foreign Keys:**
  - `telemetry_readings_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `telemetry_readings_machine_id_fkey`: `(machine_id) REFERENCES machines(machine_id)`
  - `telemetry_readings_slot_id_fkey`: `(slot_id) REFERENCES machine_slots(slot_id)`
- **Unique Constraints:** `uq_telemetry_machine_reading UNIQUE (machine_id, reading_reference)`
- **Check Constraints:** None
- **Indexes:**
  - `telemetry_readings_pkey` (UNIQUE)
  - `uq_telemetry_machine_reading` (UNIQUE)
  - `idx_telemetry_machine_time (machine_id, occurred_at DESC)`
  - `idx_telemetry_slot (slot_id)`
- **Triggers:** None

---

### 21. `device_events`
- **Mapped Java Entity / Repository:** `DeviceEvent` / `DeviceEventRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `event_id` | `bigint` (`int8`) | NO | — |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `machine_id` | `bigint` (`int8`) | NO | — |
| `event_type` | `varchar(100)` | NO | — |
| `event_reference` | `varchar(255)` | NO | — |
| `event_data` | `jsonb` | YES | — |
| `occurred_at` | `timestamptz` | NO | — |
| `received_at` | `timestamptz` | NO | `now()` |

- **Primary Key:** `device_events_pkey (event_id)`
- **Foreign Keys:**
  - `device_events_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `device_events_machine_id_fkey`: `(machine_id) REFERENCES machines(machine_id)`
- **Unique Constraints:** `uq_device_event_ref UNIQUE (event_reference)`
- **Check Constraints:** None
- **Indexes:**
  - `device_events_pkey` (UNIQUE)
  - `uq_device_event_ref` (UNIQUE)
  - `idx_device_events_machine_time (machine_id, occurred_at DESC)`
- **Triggers:** None

---

### 22. `incidents`
- **Mapped Java Entity / Repository:** `Incident` / `IncidentRepository` (operational incident grouping; nullable FK target from `alerts`)

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `incident_id` | `bigint` (`int8`) | NO | — |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `order_id` | `bigint` (`int8`) | YES | — |
| `machine_id` | `bigint` (`int8`) | NO | — |
| `assigned_user_id` | `bigint` (`int8`) | YES | — |
| `incident_type` | `varchar(100)` | NO | — |
| `severity` | `varchar(30)` | NO | — |
| `status` | `varchar(30)` | NO | `'OPEN'::character varying` |
| `description` | `text` | YES | — |
| `created_at` | `timestamptz` | NO | `now()` |
| `resolved_at` | `timestamptz` | YES | — |

- **Primary Key:** `incidents_pkey (incident_id)`
- **Foreign Keys:**
  - `incidents_assigned_user_id_fkey`: `(assigned_user_id) REFERENCES users(user_id)`
  - `incidents_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `incidents_machine_id_fkey`: `(machine_id) REFERENCES machines(machine_id)`
  - `incidents_order_id_fkey`: `(order_id) REFERENCES orders(order_id)`
- **Unique Constraints:** None
- **Check Constraints:** None
- **Indexes:**
  - `incidents_pkey` (UNIQUE)
  - `idx_incidents_assigned (assigned_user_id)`
  - `idx_incidents_machine (machine_id)`
  - `idx_incidents_order (order_id)`
- **Triggers:** None

---

### 23. `alerts`
- **Mapped Java Entity / Repository:** `Alert` / `AlertRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `alert_id` | `bigint` (`int8`) | NO | — *(IDENTITY column in V4)* |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `machine_id` | `bigint` (`int8`) | NO | — |
| `incident_id` | `bigint` (`int8`) | YES | — |
| `assigned_to` | `bigint` (`int8`) | YES | — |
| `alert_type` | `varchar(100)` | NO | — |
| `severity` | `varchar(30)` | NO | — |
| `status` | `varchar(30)` | NO | `'OPEN'::character varying` |
| `message` | `text` | YES | — |
| `created_at` | `timestamptz` | NO | `now()` |
| `acknowledged_at` | `timestamptz` | YES | — |
| `resolved_at` | `timestamptz` | YES | — |
| `slot_id` | `bigint` (`int8`) | YES | — |
| `bottle_id` | `bigint` (`int8`) | YES | — |
| `remaining_quantity_ml` | `integer` (`int4`) | YES | — |
| `threshold_ml` | `integer` (`int4`) | YES | — |
| `incident_key` | `varchar(180)` | NO | — |
| `condition_active` | `boolean` (`bool`) | NO | `true` |
| `acknowledged_by` | `bigint` (`int8`) | YES | — |
| `resolved_by` | `bigint` (`int8`) | YES | — |
| `resolution` | `varchar(1000)` | YES | — |
| `reopened_by` | `bigint` (`int8`) | YES | — |
| `reopened_at` | `timestamptz` | YES | — |
| `reopen_count` | `integer` (`int4`) | NO | `0` |
| `maintenance_ticket_id` | `bigint` (`int8`) | YES | — |

- **Primary Key:** `alerts_pkey (alert_id)`
- **Foreign Keys:**
  - `alerts_acknowledged_by_fkey`: `(acknowledged_by) REFERENCES users(user_id)`
  - `alerts_assigned_user_id_fkey`: `(assigned_to) REFERENCES users(user_id)`
  - `alerts_bottle_id_fkey`: `(bottle_id) REFERENCES inventory_bottles(bottle_id)`
  - `alerts_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `alerts_incident_id_fkey`: `(incident_id) REFERENCES incidents(incident_id)`
  - `alerts_machine_id_fkey`: `(machine_id) REFERENCES machines(machine_id)`
  - `alerts_maintenance_ticket_id_fkey`: `(maintenance_ticket_id) REFERENCES maintenance_tickets(ticket_id)`
  - `alerts_reopened_by_fkey`: `(reopened_by) REFERENCES users(user_id)`
  - `alerts_resolved_by_fkey`: `(resolved_by) REFERENCES users(user_id)`
  - `alerts_slot_id_fkey`: `(slot_id) REFERENCES machine_slots(slot_id)`
- **Unique Constraints / Unique Indexes:**
  - `uq_active_alert_incident` (UNIQUE partial): `(incident_key) WHERE status <> 'RESOLVED'`
- **Check Constraints:**
  - `ck_alert_severity`: `severity IN ('INFO', 'WARNING', 'CRITICAL')`
  - `ck_alert_status`: `status IN ('OPEN', 'ACKNOWLEDGED', 'ASSIGNED', 'RESOLVED')`
  - `ck_alert_type`: `alert_type IN ('OFFLINE', 'LOW_STOCK', 'DOOR_OPEN', 'LEAK', 'DISPENSE_FAILED')`
- **Indexes:**
  - `alerts_pkey` (UNIQUE)
  - `uq_active_alert_incident` (UNIQUE partial)
  - `idx_alerts_assigned (assigned_to)`
  - `idx_alerts_incident (incident_id)`
  - `idx_alerts_machine (machine_id)`
  - `ix_alerts_ticket (maintenance_ticket_id)`
- **Triggers:** None

---

### 24. `maintenance_tickets`
- **Mapped Java Entity / Repository:** `MaintenanceTicket` / `MaintenanceTicketRepository`

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `ticket_id` | `bigint` (`int8`) | NO | — *(IDENTITY column in V4)* |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `machine_id` | `bigint` (`int8`) | NO | — |
| `alert_id` | `bigint` (`int8`) | YES | — |
| `assigned_to` | `bigint` (`int8`) | YES | — |
| `category` | `varchar(100)` | YES | — |
| `priority` | `varchar(30)` | NO | `'MEDIUM'::character varying` *(note: check constraint enforces `LOW`/`NORMAL`/`HIGH`/`CRITICAL`; always set priority explicitly on insert)* |
| `status` | `varchar(30)` | NO | `'OPEN'::character varying` |
| `description` | `text` | YES | — |
| `corrective_action` | `text` | YES | — |
| `created_at` | `timestamptz` | NO | `now()` |
| `due_at` | `timestamptz` | YES | — |
| `completed_at` | `timestamptz` | YES | — |
| `title` | `varchar(160)` | NO | — |
| `severity` | `varchar(20)` | NO | `'WARNING'::character varying` |
| `created_by` | `bigint` (`int8`) | YES | — |
| `started_at` | `timestamptz` | YES | — |
| `repair_result` | `varchar(1000)` | YES | — |
| `repaired_at` | `timestamptz` | YES | — |
| `repaired_by` | `bigint` (`int8`) | YES | — |
| `test_command_id` | `bigint` (`int8`) | YES | — |
| `closed_at` | `timestamptz` | YES | — |
| `closed_by` | `bigint` (`int8`) | YES | — |
| `previous_operating_status` | `varchar(20)` | NO | `'ACTIVE'::character varying` |

- **Primary Key:** `maintenance_tickets_pkey (ticket_id)`
- **Foreign Keys:**
  - `maintenance_tickets_alert_id_fkey`: `(alert_id) REFERENCES alerts(alert_id)`
  - `maintenance_tickets_assigned_user_id_fkey`: `(assigned_to) REFERENCES users(user_id)`
  - `maintenance_tickets_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `maintenance_tickets_closed_by_fkey`: `(closed_by) REFERENCES users(user_id)`
  - `maintenance_tickets_created_by_fkey`: `(created_by) REFERENCES users(user_id)`
  - `maintenance_tickets_machine_id_fkey`: `(machine_id) REFERENCES machines(machine_id)`
  - `maintenance_tickets_repaired_by_fkey`: `(repaired_by) REFERENCES users(user_id)`
  - `maintenance_tickets_test_command_id_fkey`: `(test_command_id) REFERENCES dispense_commands(command_id)`
- **Unique Constraints:** None
- **Check Constraints:**
  - `ck_ticket_priority`: `priority IN ('LOW', 'NORMAL', 'HIGH', 'CRITICAL')`
  - `ck_ticket_severity`: `severity IN ('INFO', 'WARNING', 'CRITICAL')`
  - `ck_ticket_status`: `status IN ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'REPAIRED', 'TESTING', 'CLOSED')`
- **Indexes:**
  - `maintenance_tickets_pkey` (UNIQUE)
  - `idx_tickets_alert (alert_id)`
  - `idx_tickets_assigned (assigned_to)`
  - `idx_tickets_machine (machine_id)`
  - `ix_tickets_machine_active (machine_id) WHERE status <> 'CLOSED'`
- **Triggers:** None

---

### 25. `maintenance_tasks`
- **Mapped Java Entity / Repository:** `MaintenanceTask` / `MaintenanceTaskRepository` *(schema present; checklist UI/API deferred beyond MVP)*

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `task_id` | `bigint` (`int8`) | NO | — *(IDENTITY column in V4)* |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `ticket_id` | `bigint` (`int8`) | NO | — |
| `assigned_user_id` | `bigint` (`int8`) | YES | — |
| `sort_order` | `integer` (`int4`) | NO | — |
| `task_name` | `varchar(255)` | NO | — |
| `task_result` | `text` | YES | — |
| `status` | `varchar(30)` | NO | `'PENDING'::character varying` |
| `completed_at` | `timestamptz` | YES | — |

- **Primary Key:** `maintenance_tasks_pkey (task_id)`
- **Foreign Keys:**
  - `maintenance_tasks_assigned_user_id_fkey`: `(assigned_user_id) REFERENCES users(user_id)`
  - `maintenance_tasks_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `maintenance_tasks_ticket_id_fkey`: `(ticket_id) REFERENCES maintenance_tickets(ticket_id)`
- **Unique Constraints:** `uq_maintenance_tasks_ticket_order UNIQUE (ticket_id, sort_order)`
- **Check Constraints:** None
- **Indexes:**
  - `maintenance_tasks_pkey` (UNIQUE)
  - `uq_maintenance_tasks_ticket_order` (UNIQUE)
  - `idx_tasks_assigned (assigned_user_id)`
- **Triggers:** None

---

### 26. `notifications`
- **Mapped Java Entity / Repository:** `Notification` / `NotificationRepository` *(schema present; external/in-app notification delivery deferred beyond MVP)*

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `notification_id` | `bigint` (`int8`) | NO | — *(IDENTITY column in V4)* |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `user_id` | `bigint` (`int8`) | NO | — |
| `alert_id` | `bigint` (`int8`) | YES | — |
| `notification_type` | `varchar(50)` | NO | — |
| `message` | `text` | YES | — |
| `status` | `varchar(30)` | NO | `'UNREAD'::character varying` |
| `created_at` | `timestamptz` | NO | `now()` |
| `read_at` | `timestamptz` | YES | — |

- **Primary Key:** `notifications_pkey (notification_id)`
- **Foreign Keys:**
  - `notifications_alert_id_fkey`: `(alert_id) REFERENCES alerts(alert_id)`
  - `notifications_brand_id_fkey`: `(brand_id) REFERENCES brands(brand_id)`
  - `notifications_user_id_fkey`: `(user_id) REFERENCES users(user_id)`
- **Unique Constraints:** None
- **Check Constraints:** None
- **Indexes:**
  - `notifications_pkey` (UNIQUE)
  - `idx_notifications_alert (alert_id)`
  - `idx_notifications_user_status (user_id, status)`
- **Triggers:** None

---

### 27. `audit_logs`
- **Mapped Java Entity / Repository:** `AuditLogEntry` / `AuditLogRepository` (append-only JDBC/insert-only repository; NO update/delete methods)

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `id` | `bigint` (`int8`) | NO | `nextval('audit_logs_id_seq'::regclass)` |
| `actor_id` | `bigint` (`int8`) | YES | — |
| `actor_identifier` | `varchar(160)` | NO | — |
| `brand_id` | `bigint` (`int8`) | YES | — |
| `action` | `varchar(80)` | NO | — |
| `target_type` | `varchar(40)` | NO | — |
| `target_id` | `bigint` (`int8`) | YES | — |
| `machine_id` | `bigint` (`int8`) | YES | — |
| `occurred_at` | `timestamptz` | NO | `clock_timestamp()` |
| `source` | `varchar(255)` | NO | — |
| `severity` | `varchar(20)` | NO | — |
| `before_values` | `jsonb` | YES | — |
| `after_values` | `jsonb` | YES | — |
| `reason` | `varchar(1000)` | YES | — |

- **Primary Key:** `audit_logs_pkey1 (id)`
- **Foreign Keys:** None (intentionally decoupled immutable audit evidence)
- **Unique Constraints:** None
- **Check Constraints:** `audit_logs_severity_check`: `severity IN ('INFO', 'WARNING', 'CRITICAL')`
- **Indexes:**
  - `audit_logs_pkey1` (UNIQUE)
  - `ix_audit_action (action, occurred_at DESC)`
  - `ix_audit_actor (actor_id, occurred_at DESC)`
  - `ix_audit_brand_time (brand_id, occurred_at DESC)`
  - `ix_audit_machine (machine_id, occurred_at DESC)`
  - `ix_audit_target (target_type, target_id, occurred_at DESC)`
  - `ix_audit_time (occurred_at DESC, id DESC)`
- **Triggers:**
  - `audit_logs_immutable`: `BEFORE UPDATE OR DELETE` -> `EXECUTE FUNCTION reject_audit_mutation()`

---

## Legacy / Excluded Tables (2)

> **IMPORTANT:** These tables exist in PostgreSQL because migrations `V1`–`V7` are immutable. Do **NOT** create JPA entities, repositories, or services for them in the rewrite.

### L1. `audit_logs_legacy` *(LEGACY — EXCLUDED)*
- **Status:** Superseded by `audit_logs` in `V7__audit_trail_and_refund_workflow.sql`.
- **Mapped Java Entity / Repository:** **NONE (Excluded)**

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `audit_id` | `bigint` (`int8`) | NO | `nextval('audit_logs_audit_id_seq'::regclass)` |
| `brand_id` | `bigint` (`int8`) | YES | — |
| `user_id` | `bigint` (`int8`) | YES | — |
| `action` | `varchar(60)` | NO | — |
| `entity_type` | `varchar(60)` | NO | — |
| `entity_id` | `bigint` (`int8`) | NO | — |
| `old_values` | `jsonb` | YES | — |
| `new_values` | `jsonb` | YES | — |
| `source_ip` | `varchar(45)` | YES | — |
| `created_at` | `timestamptz` | NO | — |

- **Primary Key:** `audit_logs_pkey (audit_id)`
- **Foreign Keys:** `audit_logs_brand_id_fkey (brand_id -> brands)`, `audit_logs_user_id_fkey (user_id -> users)`
- **Indexes:** `audit_logs_pkey` (UNIQUE), `ix_audit_legacy_brand (brand_id, created_at)`, `ix_audit_legacy_entity (entity_type, entity_id)`
- **Triggers:** None

---

### L2. `payment_refunds` *(LEGACY — EXCLUDED)*
- **Status:** Superseded by `refunds` + `refund_dispatches` in `V7__audit_trail_and_refund_workflow.sql`.
- **Mapped Java Entity / Repository:** **NONE (Excluded)**

| Column | SQL Type | Nullable | Default |
|---|---|---|---|
| `refund_id` | `bigint` (`int8`) | NO | `nextval('payment_refunds_refund_id_seq'::regclass)` |
| `brand_id` | `bigint` (`int8`) | NO | — |
| `payment_id` | `bigint` (`int8`) | NO | — |
| `refund_reference` | `varchar(80)` | NO | — |
| `amount` | `numeric(12,2)` | NO | — |
| `reason` | `varchar(400)` | NO | — |
| `status` | `varchar(20)` | NO | — |
| `created_at` | `timestamptz` | NO | — |
| `completed_at` | `timestamptz` | YES | — |

- **Primary Key:** `payment_refunds_pkey (refund_id)`
- **Foreign Keys:** `payment_refunds_brand_id_fkey (brand_id -> brands)`, `payment_refunds_payment_id_fkey (payment_id -> payments)`
- **Unique Constraints:** `uq_refund_reference UNIQUE (refund_reference)`
- **Check Constraints:** `ck_refund_amount_positive (amount > 0)`, `ck_refund_status (status IN ('PENDING', 'COMPLETED', 'FAILED'))`
- **Indexes:** `payment_refunds_pkey` (UNIQUE), `uq_refund_reference` (UNIQUE), `ix_refunds_brand (brand_id)`, `ix_refunds_payment (payment_id)`
- **Triggers:** None
