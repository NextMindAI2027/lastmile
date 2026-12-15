-- Eliminar por completo un usuario y todos los registros relacionados.
--
-- Consulta compatible con pgAdmin Query Tool (y con psql):
--   1. Cambia el correo en la línea SET app.target_email.
--   2. Ejecuta todo el script en una sola consulta.
--
-- La operación es transaccional: si alguna eliminación falla, no se borra nada.
-- Nota: los archivos físicos de fotos/adjuntos deben eliminarse del almacenamiento
-- después de ejecutar este script.

SET app.target_email = 'correo@ejemplo.com';

BEGIN;

CREATE TEMP TABLE _target_users ON COMMIT DROP AS
SELECT id
FROM users
WHERE lower(email) = lower(current_setting('app.target_email'));

CREATE TEMP TABLE _target_shipments ON COMMIT DROP AS
SELECT id
FROM shipments
WHERE remitente_id IN (SELECT id FROM _target_users)
   OR destinatario_id IN (SELECT id FROM _target_users)
   OR transportador_id IN (SELECT id FROM _target_users)
   OR transportador_preferente_id IN (SELECT id FROM _target_users);

CREATE TEMP TABLE _target_incidents ON COMMIT DROP AS
SELECT id
FROM shipment_incidents
WHERE reporter_id IN (SELECT id FROM _target_users)
   OR shipment_id IN (SELECT id FROM _target_shipments);

CREATE TEMP TABLE _target_plans ON COMMIT DROP AS
SELECT id
FROM incident_support_plans
WHERE created_by IN (SELECT id FROM _target_users)
   OR incident_id IN (SELECT id FROM _target_incidents)
   OR shipment_id IN (SELECT id FROM _target_shipments);

CREATE TEMP TABLE _target_routes ON COMMIT DROP AS
SELECT id
FROM shipping_routes
WHERE sender_id IN (SELECT id FROM _target_users)
   OR carrier_id IN (SELECT id FROM _target_users);

DO $$
DECLARE
    n bigint;
BEGIN
    DELETE FROM notification_reads
    WHERE user_id IN (SELECT id::text FROM _target_users)
       OR notification_id IN (
           SELECT id::text
           FROM notifications
           WHERE user_id IN (SELECT id FROM _target_users)
              OR shipment_id IN (SELECT id FROM _target_shipments)
       );
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'notification_reads eliminadas: %', n;

    DELETE FROM notifications
    WHERE user_id IN (SELECT id FROM _target_users)
       OR shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'notifications eliminadas: %', n;

    DELETE FROM chat_messages
    WHERE sender_id IN (SELECT id FROM _target_users)
       OR room_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'chat_messages eliminadas: %', n;

    DELETE FROM chat_rooms
    WHERE shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'chat_rooms eliminadas: %', n;

    DELETE FROM blockchain_outbox
    WHERE shipment_id IN (SELECT id FROM _target_shipments)
       OR EXISTS (
           SELECT 1 FROM _target_users u
           WHERE COALESCE(payload::text, '') LIKE '%' || u.id::text || '%'
       );
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'blockchain_outbox eliminadas: %', n;

    DELETE FROM shipping_route_bids
    WHERE carrier_id IN (SELECT id FROM _target_users)
       OR route_id IN (SELECT id FROM _target_routes);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'shipping_route_bids eliminadas: %', n;

    DELETE FROM shipping_routes
    WHERE id IN (SELECT id FROM _target_routes);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'shipping_routes eliminadas: %', n;

    DELETE FROM shipping_route_packages
    WHERE shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'shipping_route_packages eliminadas: %', n;

    DELETE FROM bids
    WHERE transportista_id IN (SELECT id FROM _target_users)
       OR shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'bids eliminadas: %', n;

    DELETE FROM documents
    WHERE uploaded_by_id IN (SELECT id FROM _target_users)
       OR shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'documents eliminadas: %', n;

    DELETE FROM qr_tokens
    WHERE emitido_a_id IN (SELECT id FROM _target_users)
       OR consumido_por_id IN (SELECT id FROM _target_users)
       OR shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'qr_tokens eliminadas: %', n;

    DELETE FROM rankings
    WHERE transportista_id IN (SELECT id FROM _target_users)
       OR shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'rankings eliminadas: %', n;

    DELETE FROM shipment_ratings
    WHERE rater_id IN (SELECT id FROM _target_users)
       OR rated_user_id IN (SELECT id FROM _target_users)
       OR shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'shipment_ratings eliminadas: %', n;

    DELETE FROM shipment_returns
    WHERE recipient_id IN (SELECT id FROM _target_users)
       OR carrier_id IN (SELECT id FROM _target_users)
       OR received_by IN (SELECT id FROM _target_users)
       OR shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'shipment_returns eliminadas: %', n;

    DELETE FROM driver_incident_notifications
    WHERE driver_id IN (SELECT id FROM _target_users)
       OR support_plan_id IN (SELECT id FROM _target_plans)
       OR shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'driver_incident_notifications eliminadas: %', n;

    DELETE FROM incident_support_plans
    WHERE id IN (SELECT id FROM _target_plans);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'incident_support_plans eliminadas: %', n;

    DELETE FROM shipment_incidents
    WHERE id IN (SELECT id FROM _target_incidents)
       OR reporter_id IN (SELECT id FROM _target_users)
       OR shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'shipment_incidents eliminadas: %', n;

    DELETE FROM shipment_chat_messages
    WHERE author_id IN (SELECT id FROM _target_users)
       OR shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'shipment_chat_messages eliminadas: %', n;

    DELETE FROM shipment_chat_reads
    WHERE user_id IN (SELECT id FROM _target_users)
       OR shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'shipment_chat_reads eliminadas: %', n;

    DELETE FROM carrier_delivery_delays
    WHERE carrier_id IN (SELECT id FROM _target_users)
       OR shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'carrier_delivery_delays eliminadas: %', n;

    DELETE FROM delivery_validations
    WHERE carrier_id IN (SELECT id FROM _target_users)
       OR shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'delivery_validations eliminadas: %', n;

    DELETE FROM shipment_status_history
    WHERE actor_id IN (SELECT id FROM _target_users)
       OR shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'shipment_status_history eliminadas: %', n;

    DELETE FROM shipment_attachments
    WHERE shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'shipment_attachments eliminadas: %', n;

    DELETE FROM shipment_contact
    WHERE shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'shipment_contact eliminadas: %', n;

    DELETE FROM shipment_addresses
    WHERE shipment_id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'shipment_addresses eliminadas: %', n;

    DELETE FROM shipments
    WHERE id IN (SELECT id FROM _target_shipments);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'shipments eliminadas: %', n;

    DELETE FROM carrier_vehicles
    WHERE carrier_id IN (SELECT id FROM _target_users);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'carrier_vehicles eliminadas: %', n;

    DELETE FROM user_referrals
    WHERE referrer_id IN (SELECT id FROM _target_users)
       OR referred_id IN (SELECT id FROM _target_users);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'user_referrals eliminadas: %', n;

    DELETE FROM "userRegistrationLocation"
    WHERE user_id IN (SELECT id FROM _target_users);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'userRegistrationLocation eliminadas: %', n;

    DELETE FROM shipment_projection
    WHERE shipment_id IN (SELECT id::text FROM _target_shipments)
       OR sender_id IN (SELECT id::text FROM _target_users)
       OR carrier_id IN (SELECT id::text FROM _target_users)
       OR recipient_id IN (SELECT id::text FROM _target_users);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'shipment_projection eliminadas: %', n;

    DELETE FROM event_store e
    WHERE e.actor_id IN (SELECT id::text FROM _target_users)
       OR (e.aggregate_type = 'user' AND e.aggregate_id IN (SELECT id::text FROM _target_users))
       OR (e.aggregate_type = 'shipment' AND e.aggregate_id IN (SELECT id::text FROM _target_shipments))
       OR EXISTS (
           SELECT 1 FROM _target_users u
           WHERE COALESCE(e.payload::text, '') LIKE '%' || u.id::text || '%'
              OR COALESCE(e.metadata::text, '') LIKE '%' || u.id::text || '%'
       );
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'event_store eliminadas: %', n;

    DELETE FROM django_admin_log
    WHERE user_id IN (SELECT id FROM _target_users);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'django_admin_log eliminadas: %', n;

    DELETE FROM users
    WHERE id IN (SELECT id FROM _target_users);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'users eliminadas: %', n;
END $$;

COMMIT;

SELECT count(*) AS usuarios_restantes
FROM users
WHERE lower(email) = lower(current_setting('app.target_email'));
