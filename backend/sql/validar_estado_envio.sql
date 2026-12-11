-- Validación del estado y trazabilidad de un envío.
--
-- Este archivo devuelve result sets independientes para que cada consulta
-- aparezca como una grid en psql, DBeaver o DataGrip.
--
-- Uso:
--   1. Cambiar shipment_id por el UUID que se desea validar.
--   2. Ejecutar:
--      psql "$DATABASE_URL" -f backend/sql/validar_estado_envio.sql

\set ON_ERROR_STOP on
\set shipment_id '00000000-0000-0000-0000-000000000000'

-- GRID 01 - Parámetro y existencia del envío
SELECT
    :'shipment_id'::uuid AS shipment_id_consultado,
    EXISTS (
        SELECT 1
        FROM shipments AS s
        WHERE s.id = :'shipment_id'::uuid
    ) AS envio_existe;

\echo 'GRID 02 - Estado actual en shipments'
SELECT
    s.id AS shipment_id,
    s.estado AS estado_actual,
    s.created_at,
    s.updated_at,
    s.deleted_at,
    s.hora_recogida,
    s.hora_recogida_real,
    s.hora_entrega_real,
    s.estado_paquete_entrega,
    s.observacion_recogida,
    s.observacion_receptor
FROM shipments AS s
WHERE s.id = :'shipment_id'::uuid;

\echo 'GRID 03 - Resumen de consistencia del estado'
WITH ultimo_historial AS (
    SELECT h.to_status, h.occurred_at, h.id
    FROM shipment_status_history AS h
    WHERE h.shipment_id = :'shipment_id'::uuid
    ORDER BY h.occurred_at DESC, h.id DESC
    LIMIT 1
), proyeccion AS (
    SELECT p.status, p.version, p.updated_at
    FROM shipment_projection AS p
    WHERE p.shipment_id = :'shipment_id'
)
SELECT
    s.id AS shipment_id,
    s.estado AS estado_en_shipments,
    uh.to_status AS ultimo_estado_en_historial,
    uh.occurred_at AS ultimo_cambio_de_estado_at,
    p.status AS estado_en_projection,
    p.version AS version_de_projection,
    p.updated_at AS projection_updated_at,
    (uh.to_status IS NULL OR uh.to_status = s.estado) AS estado_vs_historial_consistente,
    (p.status IS NOT NULL) AS existe_proyeccion,
    (p.updated_at IS NULL OR p.updated_at >= s.created_at) AS proyeccion_con_fecha_valida
FROM shipments AS s
LEFT JOIN ultimo_historial AS uh ON TRUE
LEFT JOIN proyeccion AS p ON TRUE
WHERE s.id = :'shipment_id'::uuid;

\echo 'GRID 04 - Historial de transiciones y actor'
SELECT
    h.id AS history_id,
    h.shipment_id,
    h.from_status,
    h.to_status,
    h.observation,
    h.occurred_at,
    h.actor_id,
    u.name AS actor_name,
    u.email AS actor_email,
    u.role AS actor_role
FROM shipment_status_history AS h
LEFT JOIN users AS u ON u.id = h.actor_id
WHERE h.shipment_id = :'shipment_id'::uuid
ORDER BY h.occurred_at ASC, h.id ASC;

\echo 'GRID 05 - Validación de continuidad del historial'
WITH transiciones AS (
    SELECT
        h.id,
        h.shipment_id,
        h.from_status,
        h.to_status,
        h.occurred_at,
        LAG(h.to_status) OVER (
            PARTITION BY h.shipment_id
            ORDER BY h.occurred_at, h.id
        ) AS estado_anterior_calculado
    FROM shipment_status_history AS h
    WHERE h.shipment_id = :'shipment_id'::uuid
)
SELECT
    t.id AS history_id,
    t.shipment_id,
    t.from_status,
    t.estado_anterior_calculado,
    t.to_status,
    t.occurred_at,
    CASE
        WHEN t.estado_anterior_calculado IS NULL
            THEN t.from_status IS NULL OR t.from_status = t.estado_anterior_calculado
        ELSE t.from_status = t.estado_anterior_calculado
    END AS transicion_consistente,
    CASE
        WHEN t.estado_anterior_calculado IS NULL THEN 'PRIMERA_TRANSICION'
        WHEN t.from_status = t.estado_anterior_calculado THEN 'OK'
        ELSE 'SALTO_DE_ESTADO'
    END AS resultado_validacion
FROM transiciones AS t
ORDER BY t.occurred_at, t.id;

\echo 'GRID 06 - Proyección de lectura del envío'
SELECT p.*
FROM shipment_projection AS p
WHERE p.shipment_id = :'shipment_id';

\echo 'GRID 07 - Eventos del aggregate del envío'
SELECT
    e.id,
    e.aggregate_type,
    e.aggregate_id,
    e.event_type,
    e.version,
    e.actor_id,
    e.occurred_at,
    e.payload,
    e.metadata,
    e.idempotency_key
FROM event_store AS e
WHERE e.aggregate_id = :'shipment_id'
ORDER BY e.occurred_at ASC, e.version ASC, e.id ASC;

\echo 'GRID 08 - Actores del historial, eventos e incidentes'
WITH actores AS (
    SELECT h.actor_id AS user_id
    FROM shipment_status_history AS h
    WHERE h.shipment_id = :'shipment_id'::uuid
      AND h.actor_id IS NOT NULL
    UNION
    SELECT CASE
        WHEN NULLIF(e.actor_id, '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            THEN NULLIF(e.actor_id, '')::uuid
        ELSE NULL
    END AS user_id
    FROM event_store AS e
    WHERE e.aggregate_id = :'shipment_id'
      AND NULLIF(e.actor_id, '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    UNION
    SELECT i.reporter_id AS user_id
    FROM shipment_incidents AS i
    WHERE i.shipment_id = :'shipment_id'::uuid
)
SELECT DISTINCT
    u.id,
    u.name,
    u.email,
    u.role,
    u.company,
    u.phone,
    u.is_active,
    u.is_verified
FROM actores AS a
JOIN users AS u ON u.id = a.user_id
ORDER BY u.name, u.email;

\echo 'GRID 09 - Incidentes que afectan la trazabilidad'
SELECT
    i.*,
    reporter.name AS reporter_name,
    reporter.email AS reporter_email,
    attachment.original_name AS photo_attachment_name,
    message.body AS related_chat_message
FROM shipment_incidents AS i
LEFT JOIN users AS reporter ON reporter.id = i.reporter_id
LEFT JOIN shipment_attachments AS attachment
    ON attachment.id = i.photo_attachment_id
LEFT JOIN shipment_chat_messages AS message
    ON message.id = i.chat_message_id
WHERE i.shipment_id = :'shipment_id'::uuid
ORDER BY i.occurred_at ASC, i.id ASC;

\echo 'GRID 10 - Adjuntos referenciados por incidentes del envío'
SELECT DISTINCT a.*
FROM shipment_attachments AS a
JOIN shipment_incidents AS i ON i.photo_attachment_id = a.id
WHERE i.shipment_id = :'shipment_id'::uuid
ORDER BY a.created_at, a.id;

\echo 'GRID 11 - Timeline consolidado'
SELECT
    h.occurred_at AS timeline_at,
    'STATUS'::text AS timeline_source,
    h.id::text AS source_id,
    h.from_status AS status_from,
    h.to_status AS status_to,
    h.observation AS detail,
    h.actor_id::text AS actor_id
FROM shipment_status_history AS h
WHERE h.shipment_id = :'shipment_id'::uuid

UNION ALL

SELECT
    i.occurred_at AS timeline_at,
    'INCIDENT'::text AS timeline_source,
    i.id::text AS source_id,
    NULL::text AS status_from,
    i.severity AS status_to,
    i.description AS detail,
    i.reporter_id::text AS actor_id
FROM shipment_incidents AS i
WHERE i.shipment_id = :'shipment_id'::uuid

UNION ALL

SELECT
    e.occurred_at AS timeline_at,
    'EVENT'::text AS timeline_source,
    e.id AS source_id,
    NULL::text AS status_from,
    e.event_type AS status_to,
    e.payload::text AS detail,
    NULLIF(e.actor_id, '') AS actor_id
FROM event_store AS e
WHERE e.aggregate_id = :'shipment_id'

ORDER BY timeline_at ASC, timeline_source, source_id;

\echo 'GRID 12 - Anomalías de trazabilidad'
WITH ultimo_historial AS (
    SELECT h.to_status, h.occurred_at
    FROM shipment_status_history AS h
    WHERE h.shipment_id = :'shipment_id'::uuid
    ORDER BY h.occurred_at DESC, h.id DESC
    LIMIT 1
), conteos AS (
    SELECT
        (SELECT count(*) FROM shipment_status_history WHERE shipment_id = :'shipment_id'::uuid) AS total_historial,
        (SELECT count(*) FROM event_store WHERE aggregate_id = :'shipment_id') AS total_eventos,
        (SELECT count(*) FROM shipment_projection WHERE shipment_id = :'shipment_id') AS total_proyecciones
)
SELECT
    s.id AS shipment_id,
    s.estado AS estado_actual,
    uh.to_status AS ultimo_estado_historial,
    c.total_historial,
    c.total_eventos,
    c.total_proyecciones,
    CASE
        WHEN uh.to_status IS NOT NULL AND uh.to_status <> s.estado
            THEN 'ERROR_ESTADO_ACTUAL_DIFIERE_DEL_HISTORIAL'
        WHEN c.total_historial = 0
            THEN 'ADVERTENCIA_SIN_HISTORIAL'
        WHEN c.total_eventos = 0
            THEN 'ADVERTENCIA_SIN_EVENTOS'
        WHEN c.total_proyecciones = 0
            THEN 'ADVERTENCIA_SIN_PROYECCION'
        ELSE 'OK_SIN_ANOMALIAS_BASICAS'
    END AS resultado
FROM shipments AS s
CROSS JOIN conteos AS c
LEFT JOIN ultimo_historial AS uh ON TRUE
WHERE s.id = :'shipment_id'::uuid;

-- Nota de interpretación:
-- shipments.estado y shipment_status_history.to_status usan los estados
-- operativos del flujo (por ejemplo, EN_PUJA, EN_TRANSITO o ENTREGADO).
-- shipment_projection.status pertenece a la proyección CQRS y puede usar
-- etiquetas distintas (por ejemplo, creado/asignado/entregado); por eso se
-- muestra para comparación, pero no se compara textualmente en SQL.
