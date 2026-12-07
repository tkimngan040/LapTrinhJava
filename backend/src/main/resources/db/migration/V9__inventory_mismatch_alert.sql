ALTER TABLE alerts DROP CONSTRAINT IF EXISTS ck_alert_type;

ALTER TABLE alerts
    ADD CONSTRAINT ck_alert_type CHECK (
        alert_type IN (
            'OFFLINE',
            'LOW_STOCK',
            'DOOR_OPEN',
            'LEAK',
            'DISPENSE_FAILED',
            'INVENTORY_MISMATCH'
        )
    );
