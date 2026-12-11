BEGIN;

CREATE TABLE shipment_contact (
    shipment_id UUID PRIMARY KEY REFERENCES shipments(id) ON DELETE CASCADE,
    declared_value_amount NUMERIC(14, 2),
    declared_value_currency VARCHAR(3) NOT NULL DEFAULT 'COP',
    origin_contact VARCHAR(160) NOT NULL DEFAULT '',
    origin_phone VARCHAR(40) NOT NULL DEFAULT '',
    destination_contact VARCHAR(160) NOT NULL DEFAULT '',
    destination_phone VARCHAR(40) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

UPDATE alembic_version SET version_num = '20261007_0003';

COMMIT;