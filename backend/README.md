# Backend Envío Fácil

API en FastAPI organizada con CQRS y un registro append-only de eventos. Está alineada con los perfiles y flujos descritos en `../PERFILES_Y_FUNCIONES.md` y los contratos de `../src/models/domain.model.ts`.

## Estructura

```text
backend/
├── app/
│   ├── core/           # configuración
│   ├── db/             # motor y sesiones SQLAlchemy
│   ├── events/         # comandos, consultas, event store, catálogo y proyección
│   └── main.py         # aplicación ASGI, CORS y health check
├── migrations/         # revisiones Alembic y SQL equivalente
├── alembic.ini
├── .env.example
├── pyproject.toml
└── requirements.txt
```

## Ejecutar en desarrollo

Requiere Python 3.11 o posterior.

```powershell
cd backend
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload
```

La documentación interactiva queda en `http://localhost:8000/docs` y el health check en `http://localhost:8000/health`. La configuración local `backend/.env` apunta a PostgreSQL en `localhost:5432`, base `DataLogistic`. En otra máquina, copia `.env.example` a `.env` y ajusta `DATABASE_URL` con una URL SQLAlchemy como `postgresql+psycopg://usuario:clave@localhost:5432/entrega_chain`. El entorno se define con `ENV=development|staging|production`.

## CQRS y eventos

- **Commands:** `POST /api/v1/events` y `POST /api/v1/shipments` validan la intención, asignan versión al agregado y guardan el evento.
- **Autorización de escritura:** solo administradores o servicios internos con `X-Service-Token` válido (`EVENTS_SERVICE_TOKEN`) pueden registrar eventos. El `actor_id` se deriva del token y se rechaza con `403` cualquier valor distinto.
- **Catálogo:** `aggregate_type` y `event_type` se validan contra `app/events/catalog.py`; los valores no permitidos responden `422`.
- **Rate limiting:** las rutas `/api/v1/events` aplican un límite por IP y por tipo de operación (lectura/escritura). Login, registro, selección de perfil y cambio de contraseña tienen su propio límite. Al excederlo responden `429` con `Retry-After`. Se configura con `EVENTS_RATE_LIMIT_*` y `AUTH_RATE_LIMIT_*`. Si `RATE_LIMIT_REDIS_URL` está definido, el limitador se comparte entre workers; si no, usa memoria local.
- **Auditoría:** cada solicitud al API de eventos y cada escritura se registra en JSON dentro de `logs/audit-events.log`, con actor, agregado, resultado, IP y duración. La ruta se configura con `AUDIT_LOG_PATH`.
- **Event store:** `event_store` conserva cada evento, su actor, payload, metadata, fecha, versión e idempotency key.
- **Projector:** al registrar un evento de envío, la proyección de lectura se actualiza dentro de la misma transacción.
- **Queries:** `GET /api/v1/events/{aggregate_type}/{aggregate_id}` recupera el stream; `GET /api/v1/shipments` y `GET /api/v1/shipments/{shipment_id}` consultan la proyección.
- **Lecturas autenticadas:** todos los `GET` del API de eventos requieren Bearer token; sin token responden `401`.
- **Perfiles:** `GET /api/v1/profiles` devuelve los cuatro perfiles y su catálogo de permisos.
- **Autenticación:** `POST /api/v1/auth/login` valida usuarios existentes de Django (PBKDF2-SHA256) y emite token firmado; `GET /api/v1/auth/me` devuelve la identidad del token.
- **Envíos por usuario:** `GET /api/v1/shipments/visible` requiere Bearer token, filtra por remitente, receptor, transportista relacionado y estado; el administrador puede consultar todos.
- **Administración de usuarios:** `GET/POST/PATCH/DELETE /api/v1/admin/users` permite listar, crear, editar, cambiar rol y desactivar cuentas. Las operaciones preservan al menos un administrador activo, revocan sesiones al cambiar rol/estado y registran auditoría.
- **Administración de tarifas:** `GET/PUT /api/v1/admin/rates` persiste en backend la configuración global del panel de tarifas (catálogo, TRM, proyecciones, asignaciones y tarifas por defecto). Es un recurso singleton, solo para administradores y auditado.
- **Vigencia y tokens QR:** los QR de recogida usan tokens opacos emitidos por el backend, válidos 15 minutos y de un solo uso; los QR de entrega y devolución también validan su vigencia. Los QR de recogida pueden renovarse sin repetir la evidencia.
- **Recepción:** la confirmación del receptor exige el checklist completo y una firma válida, tanto para envíos individuales como para entregas grupales.
- **Concurrencia:** `expected_version` permite detectar comandos basados en una versión desactualizada (HTTP 409).
- **Idempotencia:** `idempotency_key` evita guardar dos veces un reintento del mismo comando.
- **Reproyección:** `python -m app.events.rebuild` reconstruye la proyección de envíos desde el event store.

Ejemplo de creación de envío:

```json
{
  "shipment_id": "ENV-1001",
  "actor_id": "user-42",
  "recipient_id": "user-77",
  "request": {
    "description": "Caja de repuestos",
    "weightKg": 4.5,
    "declaredValue": { "amount": 250000, "currency": "COP" },
    "origin": { "address": "Bogotá" },
    "destination": { "address": "Medellín" }
  }
}
```

Ejemplo para asignar un transportista al envío (versión actual esperada: 1):

```json
{
  "aggregate_type": "shipment",
  "aggregate_id": "ENV-1001",
  "event_type": "CarrierAssigned",
  "actor_id": "user-42",
  "expected_version": 1,
  "payload": { "carrier_id": "carrier-9" }
}
```

Los comandos están en `app/events/commands.py`, las consultas en `app/events/queries.py` y los tipos admitidos en `app/events/catalog.py`. El catálogo cubre cuentas, solicitudes, pujas, asignaciones, recogida, entrega, mensajes, adjuntos, notificaciones, QR, pagos y anclaje blockchain. Los eventos conservan el payload capturado; la proyección especializada implementada actualmente es la de envíos.

Los perfiles de remitente, transportista, receptor y administrador se guardan en `profiles`; sus capacidades funcionales están en `profile_permissions`. Para mantener compatibilidad con los usuarios existentes, `users.role='destinatario'` se asocia al perfil `receptor` y `users.role='admin'` al perfil `administrador`. La clave foránea impide asignar roles sin perfil. Los endpoints administrativos consultan el catálogo mediante `require_permission` (`user:read_all`, `user:manage`, `rate:read`, `rate:manage`, etc.); los endpoints operativos mantienen además sus checks de propiedad y rol específicos.

## Tests

Ejecuta la suite desde `backend/`:

```bash
python -m unittest discover -s tests -v
```

Las pruebas del API de eventos cubren `401` en lecturas y escrituras, `403` para usuarios sin permiso de escritura, `422` para valores fuera del catálogo y rechazo de `actor_id` suplantado.

## Seed de datos base

Con el esquema ya aplicado, carga los catálogos base de forma idempotente:

```bash
python -m app.db.seed
```

El seed asegura:

- País `CO` y ciudades `BOG`/`MDE`.
- Tipos de cuenta `Freemium` y `Premium`.
- Perfiles `remitente`, `transportista`, `receptor` y `administrador`.
- Los permisos de cada perfil.
- El administrador inicial, solo si no existe y están definidas `ADMIN_EMAIL` y `ADMIN_PASSWORD`.

Se puede ejecutar varias veces sin duplicar registros y sin credenciales fijas.

## Administradores y sesiones

El administrador inicial se crea solo desde `ADMIN_EMAIL`/`ADMIN_PASSWORD`. El bootstrap no reutiliza ni promueve administradores con otro correo. Para revisar cuentas administrativas legadas antes de producción:

```powershell
python scripts/disable_legacy_admins.py --keep-email admin@example.com
```

Sin `--apply` el script solo muestra las cuentas que desactivaría. Al aplicarlo, también revoca sus sesiones incrementando `token_version`.

Los tokens de acceso incluyen la versión de sesión del usuario. Cerrar sesión o cambiar la contraseña incrementa esa versión e invalida todos los tokens emitidos anteriormente.

## Almacenamiento de archivos

Las rutas se configuran con `DOCUMENTS_DIR` y `USER_PHOTOS_DIR`. Por defecto son relativas al proyecto; con `STORAGE_ROOT` o rutas absolutas se puede usar un volumen externo. Las rutas relativas históricas siguen resolviéndose bajo `STORAGE_ROOT` (por defecto, la raíz del proyecto). Si se mueven archivos existentes, hay que migrar también `shipment_attachments.file_path` y `users.photo_path`.

## Hardening de producción

- `ENV=production` exige un `AUTH_SECRET` distinto del valor por defecto; el arranque falla si falta o es inseguro.
- `/docs`, `/redoc` y `/openapi.json` se desactivan cuando `ENV=production`.
- `SecurityHeadersMiddleware` agrega `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP para el API y HSTS en producción.
- Las lecturas CQRS de envíos y eventos validan que el usuario sea participante o administrador.
- Los tokens se invalidan al cerrar sesión o cambiar la contraseña.
- Login, registro, selección de perfil y cambio de contraseña tienen rate limiting configurable con `AUTH_RATE_LIMIT_REQUESTS` y `AUTH_RATE_LIMIT_WINDOW_SECONDS`.

## Modelo de persistencia

Las tablas se gestionan con migraciones Alembic (no se crean al iniciar la API). La revisión raíz `20261005_0000` crea el esquema base (`users`, `shipments` y `bids`) que antecede al historial, por lo que `alembic upgrade head` funciona sobre una base PostgreSQL completamente vacía. Aplica revisiones con `alembic upgrade head` desde `backend/`. El rol de conexión requiere permisos `USAGE` y `CREATE` en el esquema `public`. `migrations/sql/` es un espejo histórico de las primeras revisiones y **no es una vía soportada**; ver su README. El modelo ORM y el esquema están alineados: `alembic check` debe responder “No new upgrade operations detected”. Las tablas e índices históricos están excluidos de `autogenerate` en `migrations/env.py`. El event store es un registro append-only y la proyección de lectura se reconstruye desde sus streams; las tablas operativas siguen siendo la fuente de verdad del estado actual (ver ADR 0002). Cada respuesta incluye `X-Request-ID` y se registra método, ruta, estado y duración para trazabilidad.

Antes de exponer la API fuera del entorno local se debe revisar la autorización por perfil y propiedad del recurso en el resto de endpoints. El API de eventos ya exige autenticación en lecturas, deriva `actor_id` del token, restringe escritura a administradores o servicios internos, valida el catálogo y registra auditoría. El almacenamiento de archivos es local o de volumen configurable; aún faltan antivirus, URLs firmadas y un backend externo tipo S3. Tampoco integra pasarela de pagos ni nodo blockchain; esos adaptadores deben ejecutarse como consumidores asíncronos de eventos, idealmente mediante un outbox transaccional.
