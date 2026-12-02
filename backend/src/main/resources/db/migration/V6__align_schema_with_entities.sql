-- =============================================================================
-- V6__align_schema_with_entities.sql
--
-- Brings the schema of V1–V5 into line with the entities merged on 24 November.
--
-- The 24 November branches shipped five migrations of their own, written against
-- a different naming convention: they referenced brands(id) and users(id) while
-- V1 creates brands(brand_id) and users(user_id). None of them could ever run.
-- They also duplicated three tables V4__ops.sql had already created.
--
-- The convention kept here is the one in the ERD of report chapter 2 and in
-- V1–V5: a primary key named <entity>_id. This file renames and adds columns
-- rather than recreating tables, so the sample data loaded by V5__seed.sql
-- survives.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. MACHINES — the device identifier and connectivity column were renamed,
--    and a firmware/config pair is now tracked separately.
-- ---------------------------------------------------------------------------
ALTER TABLE machines RENAME COLUMN device_identity TO device_id;
ALTER TABLE machines RENAME COLUMN connection_status TO connectivity_status;
ALTER TABLE machines ADD COLUMN config_version VARCHAR(60);
-- Written by the database, because the entity carries no created_at field.
ALTER TABLE machines ALTER COLUMN created_at SET DEFAULT NOW();

-- ---------------------------------------------------------------------------
-- 2. INVENTORY — volumes are whole millilitres in the code, not NUMERIC litres,
--    and a bottle now records its own product instead of reading it off a batch.
-- ---------------------------------------------------------------------------
ALTER TABLE inventory_bottles RENAME COLUMN initial_quantity TO initial_quantity_ml;
ALTER TABLE inventory_bottles RENAME COLUMN remaining_quantity TO remaining_quantity_ml;
ALTER TABLE inventory_bottles
    ALTER COLUMN initial_quantity_ml TYPE INTEGER USING ROUND(initial_quantity_ml)::INTEGER,
    ALTER COLUMN remaining_quantity_ml TYPE INTEGER USING ROUND(remaining_quantity_ml)::INTEGER,
    ADD COLUMN product_id BIGINT REFERENCES products (product_id),
    -- The entity has no brand field; a bottle is scoped through its slot and batch.
    ALTER COLUMN brand_id DROP NOT NULL;
UPDATE inventory_bottles b
   SET product_id = (SELECT ba.product_id FROM inventory_batches ba WHERE ba.batch_id = b.batch_id)
 WHERE b.product_id IS NULL;
CREATE INDEX ix_bottles_product ON inventory_bottles (product_id);

ALTER TABLE inventory_batches RENAME COLUMN quantity_received TO quantity;
ALTER TABLE inventory_batches RENAME COLUMN expiration_date TO expiry_date;
ALTER TABLE inventory_batches
    ALTER COLUMN quantity TYPE INTEGER USING ROUND(quantity)::INTEGER,
    ADD COLUMN received_date DATE,
    ALTER COLUMN status SET DEFAULT 'AVAILABLE';
UPDATE inventory_batches SET received_date = received_at::DATE WHERE received_date IS NULL;
ALTER TABLE inventory_batches ALTER COLUMN received_date SET NOT NULL;
ALTER TABLE inventory_batches ALTER COLUMN received_at DROP NOT NULL;

ALTER TABLE inventory_movements RENAME COLUMN quantity TO quantity_ml;
ALTER TABLE inventory_movements RENAME COLUMN quantity_before TO quantity_before_ml;
ALTER TABLE inventory_movements RENAME COLUMN quantity_after TO quantity_after_ml;
ALTER TABLE inventory_movements RENAME COLUMN user_id TO performed_by;
ALTER TABLE inventory_movements
    ALTER COLUMN quantity_ml TYPE INTEGER USING ROUND(quantity_ml)::INTEGER,
    ALTER COLUMN quantity_before_ml TYPE INTEGER USING ROUND(quantity_before_ml)::INTEGER,
    ALTER COLUMN quantity_after_ml TYPE INTEGER USING ROUND(quantity_after_ml)::INTEGER,
    ALTER COLUMN quantity_before_ml DROP NOT NULL,
    ALTER COLUMN quantity_after_ml DROP NOT NULL,
    ALTER COLUMN brand_id DROP NOT NULL,
    ADD COLUMN machine_id BIGINT REFERENCES machines (machine_id),
    ADD COLUMN slot_id BIGINT REFERENCES machine_slots (slot_id),
    ADD COLUMN previous_bottle_id BIGINT REFERENCES inventory_bottles (bottle_id),
    ADD COLUMN new_bottle_id BIGINT REFERENCES inventory_bottles (bottle_id);
ALTER TABLE inventory_movements ALTER COLUMN created_at SET DEFAULT NOW();

-- An adjustment must say why. Confirmed sprays carry their own reason.
ALTER TABLE inventory_movements ADD CONSTRAINT ck_adjustment_reason
    CHECK (movement_type <> 'ADJUST' OR (reason IS NOT NULL AND length(btrim(reason)) > 0));

-- One consumption entry per command, diagnostics included. Together with the
-- command's unique idempotency key this is the backstop against a repeated
-- device result deducting stock twice.
CREATE UNIQUE INDEX uq_inventory_command_consumption
    ON inventory_movements (command_id)
    WHERE command_id IS NOT NULL AND movement_type IN ('DISPENSE', 'DIAGNOSTIC');

-- A bottle holds its slot until it is explicitly removed, empty or not.
CREATE UNIQUE INDEX uq_bottle_active_slot_v6
    ON inventory_bottles (slot_id) WHERE slot_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3. DISPENSE COMMANDS — a command now records the dose and duration it was
--    issued with, the machine it went to, and whether it was a customer spray
--    or an operator diagnostic.
-- ---------------------------------------------------------------------------
ALTER TABLE dispense_commands RENAME COLUMN acked_at TO acknowledged_at;
ALTER TABLE dispense_commands RENAME COLUMN executed_at TO completed_at;
ALTER TABLE dispense_commands
    ADD COLUMN machine_id BIGINT REFERENCES machines (machine_id),
    ADD COLUMN dose_ml INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN spray_duration_ms INTEGER NOT NULL DEFAULT 1000,
    ADD COLUMN issued_at TIMESTAMPTZ,
    ADD COLUMN result_code VARCHAR(120),
    ADD COLUMN purpose VARCHAR(20) NOT NULL DEFAULT 'CUSTOMER',
    ADD COLUMN requested_by BIGINT REFERENCES users (user_id),
    ALTER COLUMN order_id DROP NOT NULL,
    ALTER COLUMN brand_id DROP NOT NULL,
    ALTER COLUMN command_reference SET DEFAULT gen_random_uuid()::TEXT;
ALTER TABLE dispense_commands ALTER COLUMN created_at SET DEFAULT NOW();
UPDATE dispense_commands SET issued_at = created_at, machine_id =
    (SELECT s.machine_id FROM machine_slots s WHERE s.slot_id = dispense_commands.slot_id)
 WHERE issued_at IS NULL;

-- A customer spray always belongs to an order; a diagnostic never does and
-- always names the operator who asked for it.
ALTER TABLE dispense_commands
    ADD CONSTRAINT ck_command_purpose CHECK (purpose IN ('CUSTOMER', 'DIAGNOSTIC')),
    ADD CONSTRAINT ck_command_order_scope CHECK (
        (purpose = 'CUSTOMER' AND order_id IS NOT NULL)
        OR (purpose = 'DIAGNOSTIC' AND order_id IS NULL AND requested_by IS NOT NULL));

-- ---------------------------------------------------------------------------
-- 4. ALERTS — the table keeps its key and its sample rows; the columns the
--    alert service needs are added, and the legacy vocabulary is mapped onto
--    the one the code uses.
-- ---------------------------------------------------------------------------
ALTER TABLE alerts RENAME COLUMN assigned_user_id TO assigned_to;
ALTER TABLE alerts
    ADD COLUMN slot_id BIGINT REFERENCES machine_slots (slot_id),
    ADD COLUMN bottle_id BIGINT REFERENCES inventory_bottles (bottle_id),
    ADD COLUMN remaining_quantity_ml INTEGER,
    ADD COLUMN threshold_ml INTEGER,
    ADD COLUMN incident_key VARCHAR(180),
    ADD COLUMN condition_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN acknowledged_by BIGINT REFERENCES users (user_id),
    ADD COLUMN resolved_by BIGINT REFERENCES users (user_id),
    ADD COLUMN resolution VARCHAR(1000),
    ADD COLUMN reopened_by BIGINT REFERENCES users (user_id),
    ADD COLUMN reopened_at TIMESTAMPTZ,
    ADD COLUMN reopen_count INTEGER NOT NULL DEFAULT 0;

-- Map the sample vocabulary onto the constants the Java enums declare.
UPDATE alerts SET alert_type = CASE alert_type
        WHEN 'ACTUATOR_TIMEOUT' THEN 'DISPENSE_FAILED'
        WHEN 'DISPENSE_FAILURE' THEN 'DISPENSE_FAILED'
        WHEN 'LEAK_WARNING'     THEN 'LEAK'
        ELSE alert_type END,
    severity = CASE severity
        WHEN 'HIGH'   THEN 'CRITICAL'
        WHEN 'MEDIUM' THEN 'WARNING'
        WHEN 'LOW'    THEN 'INFO'
        ELSE severity END,
    condition_active = (status <> 'RESOLVED');
UPDATE alerts SET incident_key = alert_type || ':ALERT:' || alert_id WHERE incident_key IS NULL;
ALTER TABLE alerts ALTER COLUMN incident_key SET NOT NULL;

ALTER TABLE alerts
    ADD CONSTRAINT ck_alert_type CHECK (
        alert_type IN ('OFFLINE', 'LOW_STOCK', 'DOOR_OPEN', 'LEAK', 'DISPENSE_FAILED')),
    ADD CONSTRAINT ck_alert_status CHECK (
        status IN ('OPEN', 'ACKNOWLEDGED', 'ASSIGNED', 'RESOLVED')),
    ADD CONSTRAINT ck_alert_severity CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL'));

-- One open alert per condition: a flapping sensor reopens the same row.
CREATE UNIQUE INDEX uq_active_alert_incident
    ON alerts (incident_key) WHERE status <> 'RESOLVED';

-- ---------------------------------------------------------------------------
-- 5. MAINTENANCE TICKETS — the repair workflow columns.
-- ---------------------------------------------------------------------------
ALTER TABLE maintenance_tickets RENAME COLUMN assigned_user_id TO assigned_to;
ALTER TABLE maintenance_tickets
    ADD COLUMN title VARCHAR(160),
    ADD COLUMN severity VARCHAR(20) NOT NULL DEFAULT 'WARNING',
    ADD COLUMN created_by BIGINT REFERENCES users (user_id),
    ADD COLUMN started_at TIMESTAMPTZ,
    ADD COLUMN repair_result VARCHAR(1000),
    ADD COLUMN repaired_at TIMESTAMPTZ,
    ADD COLUMN repaired_by BIGINT REFERENCES users (user_id),
    ADD COLUMN test_command_id BIGINT REFERENCES dispense_commands (command_id),
    ADD COLUMN closed_at TIMESTAMPTZ,
    ADD COLUMN closed_by BIGINT REFERENCES users (user_id),
    ADD COLUMN previous_operating_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE';
UPDATE maintenance_tickets
   SET title = COALESCE(LEFT(description, 160), 'Maintenance ticket ' || ticket_id),
       priority = CASE priority WHEN 'URGENT' THEN 'CRITICAL' WHEN 'MEDIUM' THEN 'NORMAL'
                                ELSE priority END,
       status = CASE status WHEN 'COMPLETED' THEN 'CLOSED' ELSE status END,
       closed_at = completed_at
 WHERE title IS NULL;
ALTER TABLE maintenance_tickets ALTER COLUMN title SET NOT NULL;
ALTER TABLE maintenance_tickets
    ADD CONSTRAINT ck_ticket_priority CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'CRITICAL')),
    ADD CONSTRAINT ck_ticket_status CHECK (
        status IN ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'REPAIRED', 'TESTING', 'CLOSED')),
    ADD CONSTRAINT ck_ticket_severity CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL'));

ALTER TABLE alerts ADD COLUMN maintenance_ticket_id BIGINT
    REFERENCES maintenance_tickets (ticket_id);
CREATE INDEX ix_alerts_ticket ON alerts (maintenance_ticket_id);
CREATE INDEX ix_tickets_machine_active
    ON maintenance_tickets (machine_id) WHERE status <> 'CLOSED';
