BEGIN;

ALTER TABLE shipments
    ADD COLUMN IF NOT EXISTS observacion_recogida TEXT NOT NULL DEFAULT '';

UPDATE alembic_version SET version_num = '20261007_0007';

COMMIT;
