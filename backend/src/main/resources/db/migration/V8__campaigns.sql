-- =============================================================================
-- V8__campaigns.sql
--
-- Adds the promotional campaign table required by functional requirement 2
-- ("Configure promotional campaigns, free-trial campaigns, or temporary
-- prices"). Until now the only price a customer could be charged was the slot
-- price, falling back to the product price per spray; neither could be
-- overridden for a limited period.
--
-- A campaign narrows to a product, a machine, or a single slot. The most
-- specific match that is active at order time wins, which is why the three
-- scope columns are nullable rather than split across three tables.
--
-- Naming follows V1-V7: the primary key is <entity>_id.
-- =============================================================================

CREATE TABLE campaigns (
    campaign_id      BIGSERIAL PRIMARY KEY,
    brand_id         BIGINT         NOT NULL REFERENCES brands (brand_id),
    name             VARCHAR(160)   NOT NULL,
    campaign_type    VARCHAR(20)    NOT NULL,
    product_id       BIGINT         REFERENCES products (product_id),
    machine_id       BIGINT         REFERENCES machines (machine_id),
    slot_id          BIGINT         REFERENCES machine_slots (slot_id),
    override_price   NUMERIC(12, 2),
    discount_percent NUMERIC(5, 2),
    starts_at        TIMESTAMPTZ    NOT NULL,
    ends_at          TIMESTAMPTZ    NOT NULL,
    status           VARCHAR(20)    NOT NULL DEFAULT 'ACTIVE',
    created_by       BIGINT         REFERENCES users (user_id),
    created_at       TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT ck_campaign_type
        CHECK (campaign_type IN ('PROMOTION', 'FREE_TRIAL', 'TEMPORARY_PRICE')),
    CONSTRAINT ck_campaign_status
        CHECK (status IN ('ACTIVE', 'INACTIVE', 'EXPIRED')),
    CONSTRAINT ck_campaign_window
        CHECK (ends_at > starts_at),
    -- A campaign has to say what it changes. FREE_TRIAL is the one type that
    -- needs neither column, because the price it implies is always zero.
    CONSTRAINT ck_campaign_effect
        CHECK (
            campaign_type = 'FREE_TRIAL'
                OR override_price IS NOT NULL
                OR discount_percent IS NOT NULL
        ),
    CONSTRAINT ck_campaign_override_price_non_negative
        CHECK (override_price IS NULL OR override_price >= 0),
    CONSTRAINT ck_campaign_discount_range
        CHECK (discount_percent IS NULL OR (discount_percent > 0 AND discount_percent <= 100)),
    -- At least one scope column must be set, otherwise the campaign would
    -- silently apply to every product of the brand.
    CONSTRAINT ck_campaign_scope
        CHECK (product_id IS NOT NULL OR machine_id IS NOT NULL OR slot_id IS NOT NULL)
);

CREATE INDEX ix_campaigns_brand ON campaigns (brand_id);
CREATE INDEX ix_campaigns_window ON campaigns (starts_at, ends_at);
CREATE INDEX ix_campaigns_slot ON campaigns (slot_id) WHERE slot_id IS NOT NULL;
CREATE INDEX ix_campaigns_product ON campaigns (product_id) WHERE product_id IS NOT NULL;
CREATE INDEX ix_campaigns_machine ON campaigns (machine_id) WHERE machine_id IS NOT NULL;
