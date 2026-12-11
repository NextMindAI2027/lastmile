BEGIN;

-- Crea la fila de contacto para los envíos anteriores a la migración 0003,
-- usando precio_aceptado como valor declarado cuando exista.
INSERT INTO shipment_contact (
    shipment_id,
    declared_value_amount,
    declared_value_currency,
    origin_contact,
    origin_phone,
    destination_contact,
    destination_phone,
    created_at,
    updated_at
)
SELECT
    s.id,
    s.precio_aceptado,
    COALESCE(NULLIF(s.moneda, ''), 'COP'),
    COALESCE(s.nombre_resp_remitente, ''),
    '',
    COALESCE(s.nombre_resp_destino, ''),
    '',
    COALESCE(s.created_at, now()),
    COALESCE(s.updated_at, now())
FROM shipments s
LEFT JOIN shipment_contact sc ON sc.shipment_id = s.id
WHERE sc.shipment_id IS NULL
ON CONFLICT (shipment_id) DO NOTHING;

UPDATE alembic_version SET version_num = '20261007_0004';

COMMIT;