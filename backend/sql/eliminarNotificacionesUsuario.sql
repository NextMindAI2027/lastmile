-- Eliminar todas las notificaciones de un usuario.
--
-- Uso con psql:
--   psql "$DATABASE_URL" -v user_id='<UUID_DEL_USUARIO>' -f backend/sql/eliminarNotificacionesUsuario.sql
--
-- También se puede editar el valor por defecto de user_id antes de ejecutar.
-- La operación es transaccional: si alguna eliminación falla, no se borra nada.

\set ON_ERROR_STOP on

\if :{?user_id}
\else
    \set user_id '00000000-0000-0000-0000-000000000000'
\endif

BEGIN;

WITH notificaciones_eliminadas AS (
    DELETE FROM notifications
    WHERE user_id = :'user_id'::uuid
    RETURNING id
), incidentes_eliminados AS (
    DELETE FROM driver_incident_notifications
    WHERE driver_id = :'user_id'::uuid
    RETURNING id
), lecturas_eliminadas AS (
    DELETE FROM notification_reads
    WHERE user_id = :'user_id'::text
    RETURNING id
)
SELECT
    :'user_id'::uuid AS user_id_consultado,
    (SELECT count(*) FROM notificaciones_eliminadas) AS notificaciones_eliminadas,
    (SELECT count(*) FROM incidentes_eliminados) AS notificaciones_incidentes_eliminadas,
    (SELECT count(*) FROM lecturas_eliminadas) AS marcas_lectura_eliminadas;

COMMIT;
