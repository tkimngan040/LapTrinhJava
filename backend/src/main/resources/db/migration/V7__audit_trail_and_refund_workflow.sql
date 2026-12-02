-- =============================================================================
-- V7__audit_trail_and_refund_workflow.sql
--
-- The append-only audit trail (FR10) and the refund workflow, carried over from
-- the 24 November branches with their foreign keys corrected to the column
-- names V1 and V2 actually create.
--
-- These tables are read and written through JdbcTemplate rather than JPA, and
-- they are not in the chapter 2 ERD, so their key is plain `id`: that is the
-- name the repository code selects. Every table that the ERD does describe
-- keeps its <entity>_id key.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. AUDIT TRAIL
--
-- V3__refunds_and_audit.sql created an audit_logs table for an earlier design
-- and V5__seed.sql put three sample rows in it. Nothing in the code reads it:
-- the audit service writes actor and target columns instead. The old table is
-- kept under another name rather than dropped, so no recorded history is lost.
-- ---------------------------------------------------------------------------
ALTER TABLE audit_logs RENAME TO audit_logs_legacy;
ALTER INDEX ix_audit_entity RENAME TO ix_audit_legacy_entity;
ALTER INDEX ix_audit_brand RENAME TO ix_audit_legacy_brand;

CREATE TABLE audit_logs (
    id BIGSERIAL PRIMARY KEY,
    actor_id BIGINT,
    actor_identifier VARCHAR(160) NOT NULL,
    brand_id BIGINT,
    action VARCHAR(80) NOT NULL,
    target_type VARCHAR(40) NOT NULL,
    target_id BIGINT,
    machine_id BIGINT,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    source VARCHAR(255) NOT NULL,
    severity VARCHAR(20) NOT NULL CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
    before_values JSONB,
    after_values JSONB,
    reason VARCHAR(1000)
);

-- Historical identities are snapshots. Deleting or renaming an operational row
-- must never rewrite its evidence, so there are deliberately no foreign keys.
CREATE INDEX ix_audit_time ON audit_logs (occurred_at DESC, id DESC);
CREATE INDEX ix_audit_brand_time ON audit_logs (brand_id, occurred_at DESC);
CREATE INDEX ix_audit_actor ON audit_logs (actor_id, occurred_at DESC);
CREATE INDEX ix_audit_target ON audit_logs (target_type, target_id, occurred_at DESC);
CREATE INDEX ix_audit_machine ON audit_logs (machine_id, occurred_at DESC);
CREATE INDEX ix_audit_action ON audit_logs (action, occurred_at DESC);

CREATE FUNCTION reject_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Audit records are append-only' USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER audit_logs_immutable
    BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_logs
    FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();

REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- 2. REFUND WORKFLOW
-- ---------------------------------------------------------------------------
CREATE TABLE refunds (
    id BIGSERIAL PRIMARY KEY,
    brand_id BIGINT NOT NULL REFERENCES brands (brand_id),
    order_id BIGINT NOT NULL UNIQUE REFERENCES orders (order_id),
    payment_id BIGINT NOT NULL UNIQUE REFERENCES payments (payment_id),
    refund_reference VARCHAR(80) NOT NULL UNIQUE,
    request_key VARCHAR(80) NOT NULL,
    provider VARCHAR(40) NOT NULL,
    amount BIGINT NOT NULL CHECK (amount > 0),
    currency VARCHAR(3) NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED')),
    reason VARCHAR(1000) NOT NULL CHECK (length(btrim(reason)) > 0),
    requested_by BIGINT NOT NULL REFERENCES users (user_id),
    attempt INTEGER NOT NULL DEFAULT 1 CHECK (attempt > 0),
    provider_reference VARCHAR(120),
    result_code VARCHAR(120),
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (brand_id, request_key)
);
CREATE INDEX ix_refunds_brand_time ON refunds (brand_id, created_at DESC);

CREATE TABLE refund_dispatches (
    id BIGSERIAL PRIMARY KEY,
    refund_id BIGINT NOT NULL REFERENCES refunds (id),
    attempt INTEGER NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DELIVERED')),
    delivered_at TIMESTAMPTZ,
    UNIQUE (refund_id, attempt)
);

-- A ledger for the development provider. The reference and attempt together
-- are the provider's idempotency key, so a redelivery cannot refund twice.
CREATE TABLE simulated_refund_requests (
    refund_reference VARCHAR(80) NOT NULL,
    attempt INTEGER NOT NULL,
    provider VARCHAR(40) NOT NULL,
    payment_reference VARCHAR(120) NOT NULL,
    amount BIGINT NOT NULL,
    currency VARCHAR(3) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED')),
    provider_reference VARCHAR(120) NOT NULL UNIQUE,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    completed_at TIMESTAMPTZ,
    PRIMARY KEY (refund_reference, attempt)
);

CREATE TABLE order_reviews (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL UNIQUE REFERENCES orders (order_id),
    reviewed_by BIGINT NOT NULL REFERENCES users (user_id),
    decision VARCHAR(20) NOT NULL CHECK (decision IN ('DISPENSED', 'FAILED')),
    evidence VARCHAR(1000) NOT NULL CHECK (length(btrim(evidence)) > 0),
    note VARCHAR(400) NOT NULL CHECK (length(btrim(note)) > 0),
    reviewed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE order_status_events (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL,
    previous_status VARCHAR(20),
    status VARCHAR(20) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE FUNCTION append_order_status_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO order_status_events (order_id, status) VALUES (NEW.order_id, NEW.status);
    ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
        INSERT INTO order_status_events (order_id, previous_status, status)
        VALUES (NEW.order_id, OLD.status, NEW.status);
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER orders_status_history AFTER INSERT OR UPDATE OF status ON orders
    FOR EACH ROW EXECUTE FUNCTION append_order_status_event();
CREATE TRIGGER order_reviews_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON order_reviews
    FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();
CREATE TRIGGER order_status_events_immutable
    BEFORE UPDATE OR DELETE OR TRUNCATE ON order_status_events
    FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();
