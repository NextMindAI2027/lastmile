BEGIN;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS address VARCHAR(250) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS city VARCHAR(120) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS country VARCHAR(120) NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS shipment_chat_messages (
    id UUID PRIMARY KEY,
    shipment_id UUID NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
    author_id UUID NOT NULL REFERENCES users(id),
    body TEXT NOT NULL DEFAULT '',
    attachments JSON NOT NULL DEFAULT '[]',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_shipment_chat_messages_shipment_created ON shipment_chat_messages (shipment_id, created_at);

CREATE TABLE IF NOT EXISTS shipment_chat_reads (
    shipment_id UUID NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    last_read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (shipment_id, user_id)
);

CREATE TABLE IF NOT EXISTS shipment_ratings (
    id UUID PRIMARY KEY,
    shipment_id UUID NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
    rater_id UUID NOT NULL REFERENCES users(id),
    rated_user_id UUID NOT NULL REFERENCES users(id),
    punctuality SMALLINT NOT NULL,
    package_condition SMALLINT NOT NULL,
    communication SMALLINT NOT NULL,
    comment TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_shipment_rating_rater UNIQUE (shipment_id, rater_id)
);
CREATE INDEX IF NOT EXISTS ix_shipment_ratings_rated_user ON shipment_ratings (rated_user_id);

UPDATE alembic_version SET version_num = '20261019_0008';

COMMIT;
