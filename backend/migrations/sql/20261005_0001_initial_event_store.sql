BEGIN;

CREATE TABLE event_store (
    id VARCHAR(36) PRIMARY KEY,
    aggregate_type VARCHAR(80) NOT NULL,
    aggregate_id VARCHAR(120) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    version INTEGER NOT NULL,
    actor_id VARCHAR(120) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    payload JSON NOT NULL,
    metadata JSON NOT NULL,
    idempotency_key VARCHAR(180),
    CONSTRAINT uq_event_stream_version UNIQUE (aggregate_type, aggregate_id, version),
    CONSTRAINT uq_event_store_idempotency_key UNIQUE (idempotency_key)
);

CREATE INDEX ix_event_store_aggregate_type ON event_store (aggregate_type);
CREATE INDEX ix_event_store_aggregate_id ON event_store (aggregate_id);
CREATE INDEX ix_event_store_event_type ON event_store (event_type);
CREATE INDEX ix_event_store_actor_id ON event_store (actor_id);
CREATE INDEX ix_event_store_occurred_at ON event_store (occurred_at);

CREATE TABLE shipment_projection (
    shipment_id VARCHAR(120) PRIMARY KEY,
    status VARCHAR(40) NOT NULL DEFAULT 'creado',
    sender_id VARCHAR(120) NOT NULL,
    carrier_id VARCHAR(120),
    recipient_id VARCHAR(120),
    state JSON NOT NULL DEFAULT '{}'::json,
    version INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ix_shipment_projection_status ON shipment_projection (status);
CREATE INDEX ix_shipment_projection_sender_id ON shipment_projection (sender_id);
CREATE INDEX ix_shipment_projection_carrier_id ON shipment_projection (carrier_id);
CREATE INDEX ix_shipment_projection_recipient_id ON shipment_projection (recipient_id);

CREATE TABLE alembic_version (
    version_num VARCHAR(32) NOT NULL PRIMARY KEY
);
INSERT INTO alembic_version (version_num) VALUES ('20261005_0001');

COMMIT;
