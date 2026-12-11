BEGIN;

CREATE TABLE profiles (
    code VARCHAR(32) PRIMARY KEY,
    database_role VARCHAR NOT NULL UNIQUE,
    display_name VARCHAR(80) NOT NULL,
    description VARCHAR(500) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE profile_permissions (
    profile_code VARCHAR(32) NOT NULL REFERENCES profiles(code) ON DELETE CASCADE,
    permission_code VARCHAR(100) NOT NULL,
    description VARCHAR(250) NOT NULL,
    PRIMARY KEY (profile_code, permission_code)
);

INSERT INTO profiles (code, database_role, display_name, description) VALUES
    ('remitente', 'remitente', 'Remitente', 'Crea envíos, selecciona ofertas y supervisa la entrega.'),
    ('transportista', 'transportista', 'Transportista', 'Presenta ofertas, recoge paquetes y actualiza su seguimiento.'),
    ('receptor', 'destinatario', 'Receptor', 'Consulta paquetes asignados y confirma su recepción y transacción.'),
    ('administrador', 'admin', 'Administrador', 'Supervisa operaciones, usuarios, transacciones, nodos y alertas.');

INSERT INTO profile_permissions (profile_code, permission_code, description) VALUES
    ('remitente', 'shipment:create', 'Crear solicitudes de envío'),
    ('remitente', 'shipment:read_own', 'Consultar y filtrar envíos propios'),
    ('remitente', 'bid:read', 'Consultar ofertas recibidas'),
    ('remitente', 'bid:accept', 'Aceptar una oferta de transporte'),
    ('remitente', 'qr:create', 'Generar y compartir códigos QR de asignación'),
    ('remitente', 'tracking:read', 'Consultar el seguimiento y la línea de tiempo'),
    ('remitente', 'chat:read_write', 'Conversar con participantes del envío'),
    ('remitente', 'notification:read', 'Consultar notificaciones'),
    ('remitente', 'wallet:read', 'Consultar la billetera y sus transacciones'),
    ('transportista', 'shipment:search', 'Buscar envíos disponibles'),
    ('transportista', 'bid:create', 'Presentar ofertas de transporte'),
    ('transportista', 'bid:withdraw_own', 'Retirar ofertas propias'),
    ('transportista', 'pickup:confirm', 'Confirmar la recogida del paquete'),
    ('transportista', 'tracking:update_assigned', 'Actualizar el seguimiento de envíos asignados'),
    ('transportista', 'tracking:read_assigned', 'Consultar el seguimiento de envíos asignados'),
    ('transportista', 'qr:scan', 'Escanear códigos QR de recogida'),
    ('transportista', 'attachment:create', 'Adjuntar documentos y fotografías'),
    ('transportista', 'chat:read_write', 'Conversar con participantes del envío'),
    ('receptor', 'shipment:read_assigned', 'Consultar paquetes dirigidos al receptor'),
    ('receptor', 'qr:scan', 'Escanear y consultar códigos QR'),
    ('receptor', 'delivery:inspect', 'Registrar la inspección del paquete'),
    ('receptor', 'delivery:confirm', 'Confirmar recepción y firma'),
    ('receptor', 'transaction:confirm', 'Confirmar o rechazar la transacción de entrega'),
    ('receptor', 'rating:create', 'Calificar el servicio de transporte'),
    ('receptor', 'chat:read_write', 'Conversar con participantes del envío'),
    ('receptor', 'notification:read', 'Consultar notificaciones'),
    ('administrador', 'dashboard:read_all', 'Consultar métricas globales'),
    ('administrador', 'shipment:read_all', 'Monitorear todos los envíos'),
    ('administrador', 'user:read_all', 'Consultar usuarios'),
    ('administrador', 'transaction:read_all', 'Consultar transacciones'),
    ('administrador', 'network:read', 'Supervisar nodos y estado de la red'),
    ('administrador', 'alert:manage', 'Revisar y atender alertas del sistema');

ALTER TABLE users
    ADD CONSTRAINT fk_users_role_profiles_database_role
    FOREIGN KEY (role) REFERENCES profiles(database_role);

UPDATE alembic_version SET version_num = '20261005_0002';

COMMIT;
