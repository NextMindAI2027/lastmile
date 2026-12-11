BEGIN;

-- Distancia estimada por el remitente (km). NULL cuando no se informa.
ALTER TABLE shipments
    ADD COLUMN IF NOT EXISTS distancia_km NUMERIC(8, 2);

UPDATE alembic_version SET version_num = '20261007_0005';

COMMIT;