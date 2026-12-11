-- Consultar un envío y todas sus relaciones principales.
--
-- Uso con psql:
--   psql "$DATABASE_URL" -f backend/sql/consultar_envio.sql
--
-- Cambia el valor de shipment_id antes de ejecutar el archivo.
-- Cada SELECT intencionalmente devuelve un result set independiente;
-- clientes como psql, DBeaver y DataGrip lo muestran como una grid separada.

\set ON_ERROR_STOP on
\set shipment_id '00000000-0000-0000-0000-000000000000'

-- Valida que el parámetro tenga formato UUID antes de ejecutar las grids.
SELECT :'shipment_id'::uuid AS shipment_id_consultado;

\echo 'GRID 01 - Envío'
SELECT s.*
FROM shipments AS s
WHERE s.id = :'shipment_id'::uuid;

\echo 'GRID 02 - Usuarios relacionados con el envío'
SELECT DISTINCT
    r.relacion,
    u.id,
    u.email,
    u.name,
    u.role,
    u.company,
    u.phone,
    u.photo_path,
    u.address,
    u.city,
    u.country,
    u.city_id,
    u.usage_type,
    u.account_type_id,
    u.bc_node_id,
    u.rating_avg,
    u.rating_count,
    u.is_active,
    u.is_staff,
    u.is_superuser,
    u.is_verified,
    u.created_at,
    u.updated_at,
    u.last_login
FROM shipments AS s
CROSS JOIN LATERAL (
    VALUES
        ('remitente', s.remitente_id),
        ('destinatario', s.destinatario_id),
        ('transportador', s.transportador_id),
        ('transportador_preferente', s.transportador_preferente_id)
) AS r(relacion, user_id)
JOIN users AS u ON u.id = r.user_id
WHERE s.id = :'shipment_id'::uuid
ORDER BY r.relacion, u.name;

\echo 'GRID 03 - Historial de estados'
SELECT h.*
FROM shipment_status_history AS h
WHERE h.shipment_id = :'shipment_id'::uuid
ORDER BY h.occurred_at, h.id;

\echo 'GRID 04 - Contacto y forma de pago'
SELECT c.*
FROM shipment_contact AS c
WHERE c.shipment_id = :'shipment_id'::uuid;

\echo 'GRID 05 - Pujas'
SELECT b.*
FROM bids AS b
WHERE b.shipment_id = :'shipment_id'::uuid
ORDER BY b.created_at, b.id;

\echo 'GRID 06 - Adjuntos'
SELECT a.*
FROM shipment_attachments AS a
WHERE a.shipment_id = :'shipment_id'::uuid
ORDER BY a.created_at, a.id;

\echo 'GRID 07 - Relación de direcciones del envío'
SELECT sa.*
FROM shipment_addresses AS sa
WHERE sa.shipment_id = :'shipment_id'::uuid
ORDER BY sa.kind;

\echo 'GRID 08 - Direcciones completas del envío'
SELECT
    sa.shipment_id,
    sa.kind,
    sa.created_at AS shipment_address_created_at,
    a.*
FROM shipment_addresses AS sa
JOIN addresses AS a ON a.id = sa.address_id
WHERE sa.shipment_id = :'shipment_id'::uuid
ORDER BY sa.kind;

\echo 'GRID 09 - Países de las direcciones del envío'
SELECT DISTINCT c.*
FROM shipment_addresses AS sa
JOIN addresses AS a ON a.id = sa.address_id
JOIN countries AS c ON c.code = a.country_code
WHERE sa.shipment_id = :'shipment_id'::uuid
ORDER BY c.code;

\echo 'GRID 10 - Mensajes del chat del envío'
SELECT m.*
FROM shipment_chat_messages AS m
WHERE m.shipment_id = :'shipment_id'::uuid
ORDER BY m.created_at, m.id;

\echo 'GRID 11 - Lecturas del chat del envío'
SELECT r.*
FROM shipment_chat_reads AS r
WHERE r.shipment_id = :'shipment_id'::uuid
ORDER BY r.last_read_at, r.user_id;

\echo 'GRID 12 - Incidentes del envío'
SELECT i.*
FROM shipment_incidents AS i
WHERE i.shipment_id = :'shipment_id'::uuid
ORDER BY i.occurred_at, i.id;

\echo 'GRID 13 - Calificaciones del envío'
SELECT r.*
FROM shipment_ratings AS r
WHERE r.shipment_id = :'shipment_id'::uuid
ORDER BY r.created_at, r.id;

\echo 'GRID 14 - Proyección de lectura'
SELECT p.*
FROM shipment_projection AS p
WHERE p.shipment_id = :'shipment_id';

\echo 'GRID 15 - Eventos del envío'
SELECT e.*
FROM event_store AS e
WHERE e.aggregate_id = :'shipment_id'
   OR e.aggregate_id = :'shipment_id'::uuid::text
ORDER BY e.occurred_at, e.version, e.id;

\echo 'GRID 16 - Tipos de cuenta de los usuarios relacionados'
SELECT DISTINCT at.*
FROM shipments AS s
CROSS JOIN LATERAL (
    VALUES
        (s.remitente_id),
        (s.destinatario_id),
        (s.transportador_id),
        (s.transportador_preferente_id)
) AS related_users(user_id)
JOIN users AS u ON u.id = related_users.user_id
JOIN account_types AS at ON at.id = u.account_type_id
WHERE s.id = :'shipment_id'::uuid
ORDER BY at.id;

\echo 'GRID 17 - Ciudades de los usuarios relacionados'
SELECT DISTINCT c.*
FROM shipments AS s
CROSS JOIN LATERAL (
    VALUES
        (s.remitente_id),
        (s.destinatario_id),
        (s.transportador_id),
        (s.transportador_preferente_id)
) AS related_users(user_id)
JOIN users AS u ON u.id = related_users.user_id
JOIN cities AS c ON c.code = u.city_id
WHERE s.id = :'shipment_id'::uuid
ORDER BY c.code;

-- Nota de seguridad:
-- La grid de usuarios no incluye password ni public_key_b64. Si se necesita
-- una inspección administrativa completa, agréguense explícitamente esas
-- columnas en la GRID 02 y ejecútese el script con permisos restringidos.
