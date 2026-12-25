# Zonas de ubicación (geolocalización) — funcionamiento

## Alcance

Lo que en el código se llama **zonas de geolocalización** (`geolocationzone` / `user_geolocation_zones`): polígonos cargados desde archivos `.geojson`, asociados a un **departamento** y una **ciudad**, junto con la **ubicación de registro GPS** del usuario, la marca **`islocal`** y su uso en el **círculo de confianza** al crear un envío. No se incluyen geocercas de entrega (`delivery_geofence`, `/geo/geofence`, `/geo/validate`, `geofence.py`), que son independientes y solo validan la ubicación en las entregas.

```text
Admin (/paneladmin → Soporte → GeoEasy)
  └─ TestGeoEasy → parse .geojson → modal Leaflet (nombre + departamento + ciudad)
       → POST /api/v1/geo/geolocation-zones
       └─ geo/router.py → geo/service.py
            ├─ normaliza Polygon/MultiPolygon y valida departamento/ciudad
            ├─ INSERT geolocationzone (department, city, geojson JSON + geom PostGIS)
            └─ asigna usuarios existentes del mismo departamento/ciudad dentro del polígono
                 → INSERT user_geolocation_zones + users.islocal = true

Usuario (/registro)
  └─ dirección (departamento/ciudad) + GPS navegador → POST /api/v1/auth/register
       ├─ INSERT userRegistrationLocation
       ├─ filtra zonas por departamento y ciudad
       ├─ valida (latitud, longitud) contra esos polígonos
       ├─ dentro → users.islocal = true + mensaje de bienvenida
       └─ fuera  → users.islocal = false + mensaje de advertencia (registro continúa)

Remitente crea envío (POST /api/v1/shipments)
  └─ destinatario registrado → zonas asignadas (o fallback círculo 200 m)
       ├─ destino dentro de alguna zona → crea envío sin aviso
       ├─ fuera y sin confirmar → 409 → modal “Círculo de confianza”
       └─ confirmado → crea envío + alarma recipient_outside_geolocation_zone
```

## 1. Base de datos

Migraciones `backend/migrations/versions/20261224_0027_geolocationzone.py` (tablas base) y `20261225_0045_geolocation_zone_department_city_islocal.py` (departamento/ciudad e `islocal`):

| Tabla | Campos | Notas |
|---|---|---|
| `geolocationzone` | `id` UUID PK, `name` varchar(160), `filename` varchar(255), `department` varchar(120), `city` varchar(120), `geometry_type` varchar(20), `geojson` JSON, `created_by_id` FK `users.id` (`SET NULL`), `created_at`, `updated_at` | `department` y `city` definen el filtro de ubicación; índice por `created_at`; en PostgreSQL agrega `geom geometry(Geometry,4326)` con índice GiST |
| `user_geolocation_zones` | `user_id` FK `users.id` (`CASCADE`), `zone_id` FK `geolocationzone.id` (`CASCADE`), `assigned_at` | PK compuesta (`user_id`, `zone_id`) + índice por `zone_id` |
| `userRegistrationLocation` | `id` UUID PK, `user_id` único FK `users.id` (`CASCADE`), `latitude` numeric(10,7), `longitude` numeric(10,7), `accuracy_m` numeric(10,2), `captured_at`, `created_at` | Migración `20261128_0036_user_registration_location.py` |
| `users.islocal` | Booleano `NOT NULL`, por defecto `false` | Marca al usuario: `true` si su ubicación de registro quedó dentro de una zona de su departamento/ciudad; `false` si no. La migración marca `true` a usuarios que ya tenían asignaciones |

- El modelo ORM está en `backend/app/geo/models.py` (`GeolocationZone` con `department` y `city`, y `UserGeolocationZone`); `UserRegistrationLocation` y `AppUser.islocal` en `backend/app/auth/models.py`.
- La migración `20261223_0019_geo_easy.py` habilita PostGIS; las zonas guardan su geometría con `ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(...),4326))` en `_store_geolocation_zone_geometry` (`backend/app/geo/service.py`). Esa columna `geom` se mantiene en base de datos, pero las validaciones de pertenencia en runtime usan el JSON almacenado, no PostGIS.
- La migración `20261225_0046_version_history_trust_circle_zones.py` registra la versión `1.14.0` en `version_history`; `20261225_0047_backfill_existing_zone_locations.py` completa departamento/ciudad en las zonas existentes de `PuenteNacional.geojson` (Santander / Puente Nacional) y `Comuna10LaCandelarioMedellin.geojson` (Antioquia / Medellín), y `20261225_0048_version_history_zone_location_backfill.py` registra la versión `1.14.1`.
- `ModeloDB/modeloDB.md` es anterior a estas tablas (revisión `20261125_0025`); no las documenta todavía.

## 2. Backend

### Endpoints de zonas

Router en `backend/app/geo/router.py`, incluido en `main.py` con prefijo `/api/v1` → rutas reales bajo `/api/v1/geo/...`:

| Método y ruta | Permiso | Función |
|---|---|---|
| `GET /api/v1/geo/geolocation-zones` | Solo administrador (`require_admin`) | Lista zonas con `department`, `city`, `geojson`, `assigned_count` y `assigned_users` |
| `POST /api/v1/geo/geolocation-zones` | Solo administrador | Crea zona desde `multipart/form-data`: `file` (.geojson), `name`, `department` y `city`; responde `201` |
| `GET /api/v1/geo/geolocation-zones/{zone_id}/users` | Solo administrador | Usuarios asignados a una zona |

Validaciones del `POST` (`backend/app/geo/router.py:164-228`):
- Extensión `.geojson` obligatoria; archivo no vacío; máximo 10 MB (`413`); JSON válido (`422`).
- El servicio normaliza y acepta `Polygon`, `MultiPolygon`, `Feature`, `FeatureCollection` y `GeometryCollection`; rechaza `Point`, `LineString`, etc. (`_normalize_geojson_payload`, `service.py`).
- Valida coordenadas (`-180..180` longitud, `-90..90` latitud), cierra anillos si falta el último punto y exige mínimo 3 posiciones.
- Nombre: usa `name` del formulario; si falta, busca `properties.name|nombre|title|titulo`; si no, el nombre del archivo; por defecto `"Zona sin nombre"` (`_resolve_zone_name`).
- **Departamento y ciudad:** usa `department` y `city` del formulario o, si faltan, `properties.department|departamento` y `properties.city|ciudad|municipio` del GeoJSON; el departamento debe ser un departamento válido de Colombia (`canonical_department`) y la ciudad debe tener entre 2 y 120 caracteres. Si faltan o son inválidos responde `422` (`_resolve_zone_location`).
- La comparación de departamento/ciudad normaliza tildes, mayúsculas y espacios; `Bogotá`/`Bogotá D.C.` se tratan como equivalentes (`normalize_city_key`).

### Creación y asignación

`create_geolocation_zone` (`backend/app/geo/service.py`) hace, en una transacción:
1. Normaliza la geometría y resuelve departamento/ciudad.
2. Crea la fila en `geolocationzone` con `department`, `city` y `geojson`; guarda `geom` en PostgreSQL.
3. Llama a `assign_geolocation_zone_to_users`:
   - Consulta todas las `userRegistrationLocation` junto con la dirección del usuario (`AppUser.address`).
   - Filtra primero por departamento y ciudad: parsea la dirección del usuario (`"línea, ciudad, departamento"`) y compara con los campos de la zona.
   - Solo para los usuarios que coinciden en ubicación, prueba su punto GPS contra el polígono GeoJSON con `_point_in_geojson_polygon` (soporta `Polygon`/`MultiPolygon`, huecos y bordes).
   - Inserta las asignaciones faltantes en `user_geolocation_zones` y marca `users.islocal = true` para los usuarios asignados.
4. El endpoint confirma la transacción y devuelve la zona con `assigned_users`.

### Registro de usuario

- `RegistroUbicacion.tsx` pide GPS con `navigator.geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000 })` y obtiene `latitude`, `longitude`, `accuracy_m`, `captured_at`.
- En `RegistroPage.tsx` la ubicación es obligatoria para continuar; se envía como `registration_location` junto con la dirección estructurada (`"dirección, ciudad, departamento"`).
- `RegisterCommand` exige `registration_location` (`backend/app/auth/schemas.py:12,77`) y valida la dirección con ciudad y departamento.
- `POST /api/v1/auth/register` (`backend/app/auth/router.py:267`) crea el usuario, inserta `userRegistrationLocation`, hace `flush` y ejecuta la validación de Círculo de Confianza:
  1. Extrae ciudad y departamento de `command.address` con `parse_address_location` (`backend/app/core/address_validation.py`).
  2. Llama a `_assign_registration_geolocation_zones`, que en una transacción anidada ejecuta `assign_geolocation_zones_for_user_location`:
     - Filtra las zonas existentes por **departamento y ciudad**.
     - Si no hay zonas para esa ubicación, no asigna ninguna.
     - Para las zonas del departamento/ciudad, valida `(longitud, latitud)` contra cada polígono.
     - Si el punto está dentro de una o más zonas, inserta las asignaciones en `user_geolocation_zones` y devuelve los IDs de las zonas coincidentes.
  3. Marca `user.islocal = true` si hubo al menos una zona coincidente; en caso contrario `user.islocal = false`.
  4. El registro **siempre se completa** (aunque no haya zona o la asignación falle; los errores se registran pero no revierten el alta).
  5. La respuesta de registro incluye `user.islocal` y `circulo_confianza_message`:
     - Dentro de zona: `"Círculo de Confianza: su actual ubicación esta dentro de una zona geografica incluida en la operación de Envío Fácil"`.
     - Fuera de zona: `"Círculo de Confianza: su actual ubicación no está dentro de una zona geografica incluida en la operación de Envío Fáci, algunas validaciones de seguridad (Comprobar ubicación local) no podrán realizarse."`.
- También existe `get_user_geolocation_zones`, usada al crear envíos y no expuesta como endpoint de usuario.
- Si las tablas de zonas no existen (por ejemplo en pruebas con esquemas mínimos), el registro continúa con `islocal = false` y el mensaje de fuera de zona.

## 3. Uso en la creación de envíos: círculo de confianza

No es geocerca: es la validación de que el destinatario esté en una zona asignada o cerca de su ubicación de registro.

En `POST /api/v1/shipments` (`backend/app/shipments/router.py`):
1. Si el `destination_email` corresponde a un usuario activo con rol `destinatario`, `_recipient_trust_zone_data` (`router.py:115`) carga sus zonas desde `user_geolocation_zones`. Si no tiene zonas, usa `userRegistrationLocation` como fallback.
2. Si hay zonas, ubicación o `validate_delivery_location` activo, geocodifica la dirección destino con Nominatim (`geo_service.geocode_address`) para obtener el punto central.
3. Calcula `recipient_outside_trust_circle` (`router.py:2389`):
   - Con zonas: usa `point_in_local_polygon` sobre cada zona asignada; está dentro si el destino cae en cualquiera.
   - Sin zonas pero con ubicación de registro: usa círculo de confianza de 200 m con Haversine (`is_point_within_trust_circle`, `service.py:437`).
4. Si está fuera y `confirm_outside_trust_circle` es falso → responde `409` con el mensaje de “círculo de confianza” y no crea el envío (`router.py:2408`). El frontend (`CreacionSolicitudEntregaPage.tsx:934`) captura el `409` como `RecipientOutsideTrustCircleError` y muestra el modal (`:1177`); al confirmar reenvía con `confirm_outside_trust_circle: true` (`:955`).
5. Si se confirma, crea el envío y registra una alarma en `system_alarms`: prioridad `Alta`, tipo `recipient_outside_geolocation_zone`, con datos del destinatario, coordenadas destino y `zone_names` (`router.py:2488-2509`; tipo en `backend/app/alarms/service.py:22`). Se consulta en Panel Admin → Alarmas (`GET /api/v1/admin/support/alarms`).

Notas del flujo:
- Si el destinatario no está registrado (invitado), no se valida círculo de confianza.
- Si Nominatim falla y `validate_delivery_location` está desactivado, solo se registra un warning y la validación de zona se omite.
- Las rutas multi-destinatario (`/api/v1/shipping-routes`) no aplican esta validación de zonas; allí solo existe la geocerca cuando está activa.

## 4. Frontend y enrutamiento

| Pieza | Ruta / ubicación | Función |
|---|---|---|
| Ruta del panel | `src/app/routes.tsx:96` → `/paneladmin` | `ProtectedRoute` solo rol `administrador`; página cargada con lazy |
| Navegación | `PanelAdminSidebar.tsx:208` | Subítem **Soporte → GeoEasy** con `data-nav="geoeasy-test"` |
| Vista | `PanelAdminPage.tsx:969` | Estado interno `view = 'geoeasy-test'`; no tiene URL propia, al recargar `/paneladmin` vuelve a `dashboard` |
| Pantalla | `TestGeoEasy.tsx` | Pasos de pruebas manuales de GeoEasy; el paso 05 es la sección **geoJSON** (`:643`) |
| Parser cliente | `utils/geoeasyGeoJson.ts` | Valida extensión, tamaño ≤10 MB, JSON, tipos permitidos, coordenadas y anillos; extrae nombre, departamento, ciudad y estadísticas (`parseGeoJsonPayload`, `parseGeoJsonFile`) |
| Mapa | `GeoJsonZoneMapModal.tsx` | Modal fullscreen con Leaflet + OpenStreetMap; dibuja el polígono y permite editar nombre, seleccionar departamento y ciudad, y pulsar “Crear zona de geolocalización” |
| Servicio API | `src/services/auth/geo.ts` | `getGeolocationZones` y `createGeolocationZone(session, file, name, department, city)` |
| Registro GPS | `src/features/registro/components/RegistroUbicacion.tsx` | Captura GPS obligatoria en el paso de contacto |
| Modal Círculo de Confianza | `src/features/registro/components/CirculoConfianzaModal.tsx` | Muestra al registrarse el mensaje de bienvenida o de advertencia según `islocal`; al pulsar “Continuar” redirige a login o home |
| Modal círculo en envío | `src/features/creacionsolicitudentrega/pages/CreacionSolicitudEntregaPage.tsx` | Aviso y confirmación para crear envío fuera de zona |

Flujo UI al crear una zona:
1. Admin entra a `/paneladmin` → **Soporte → GeoEasy**; al montar se ejecutan `GET /geo/config` y `GET /geo/geolocation-zones` (`TestGeoEasy.tsx`).
2. Selecciona un `.geojson`; el cliente lo parsea, extrae nombre/departamento/ciudad si vienen en `properties`, abre `GeoJsonZoneMapModal` y preselecciona los valores válidos.
3. El modal muestra el polígono; el admin completa o cambia **Departamento** y **Ciudad** (selects basados en `COLOMBIA_DEPARTMENTS`), y el nombre. El botón de guardar permanece deshabilitado hasta tener los tres datos.
4. Al guardar se envía `file`, `name`, `department` y `city` a `POST /api/v1/geo/geolocation-zones`.
5. La respuesta trae `assigned_count` y `assigned_users`; se muestra “Zona creada: …” con hasta 5 usuarios asignados y el total, y la zona se agrega a la lista “Zonas de geolocalización creadas” con departamento, ciudad, archivo, tipo, asignados y fecha.
6. El botón **Actualizar** vuelve a consultar la lista.

Flujo UI al registrarse:
- La dirección del usuario se captura con el componente `Location` (departamento/ciudad/dirección); la ubicación GPS con `RegistroUbicacion`.
- Al recibir la respuesta de `POST /auth/register`, `RegistroPage` muestra `CirculoConfianzaModal` con el mensaje exacto devuelto por el backend y el ícono de éxito (`islocal=true`) o advertencia (`islocal=false`).
- Al pulsar **Continuar** navega a `/login` (si hay doble opt-in/validación de correo) o a `/app/home`; el registro ya quedó guardado con `islocal`.

## 5. Otros artefactos de “ubicación” que no son estas zonas

Para no confundir flujos:
- **Catálogo país/ciudad (BD):** `countries` y `cities`; endpoints públicos `GET /api/v1/locations/countries` y `GET /api/v1/locations/cities?country_code=CO` (`backend/app/locations/router.py:12,20`). Se usan en registro, perfil, configuración y edición de usuarios del panel (`src/services/locations.ts`).
- **Localidades/barrios (solo frontend):** `src/features/location/data/localidades.ts` y `Location.tsx:51` usan datos estáticos de Bogotá, Medellín, Cali, Barranquilla, Cartagena y Bucaramanga. Son UX de direcciones; no se guardan como zonas ni intervienen en la asignación.
- **Geocercas (excluidas):** `shipments.delivery_geofence`, `/geo/geofence`, `/geo/shipments/{id}/geofence`, `/geo/validate`, `store_shipment_geofence`, `point_in_shipment_geofence` y la alarma `delivery_outside_geofence`. La pantalla GeoEasy también muestra pruebas de estas, pero no forman parte de las zonas.

## 6. Pruebas y limitaciones actuales

Pruebas existentes:
- `backend/tests/test_geolocation_zones.py` (8 tests): pertenencia a polígono; creación con asignación a usuarios del mismo departamento/ciudad; filtro por departamento/ciudad al crear zona; asignación de nuevos usuarios; API crear/listar/usuarios con departamento/ciudad; rechazo de archivo inválido y de zona sin departamento/ciudad válidos; registro dentro/fuera de zona con mensajes e `islocal`; y registro con coordenadas dentro del polígono pero con departamento/ciudad distintos (no asigna ni marca local).
- `backend/tests/test_registration_location.py` (3 tests): esquema de ubicación obligatoria y rangos.
- `backend/tests/test_shipping_routes.py`: pruebas de círculo de confianza (409 sin confirmar, 201 confirmado con alarma, 201 dentro sin alarma) sobre `POST /api/v1/shipments`.
- `backend/tests/test_geo_easy.py`: carga y validación de `PuenteNacional.geojson` con `setLocalPolygon`.
- No hay prueba E2E Playwright específica de la sección geoJSON/GeoEasy.

Observaciones de funcionamiento actual:
- Solo existe crear/listar/ver usuarios de zona; **no hay** endpoints para editar, eliminar, desasignar o recalcular zonas. Las zonas de Puente Nacional y Medellín creadas antes de esta versión fueron completadas por migración (`20261225_0047`); cualquier otra zona antigua con `department`/`city` vacíos no coincidirá con el filtro hasta que se cree de nuevo con esos datos.
- La asignación ocurre solo al crear una zona y al registrarse un usuario; si la ubicación cambia o se crea un usuario por admin, no se recalcula automáticamente (`islocal` queda `false` por defecto para altas administrativas).
- `GET /auth/me`, `GET /auth/profile` y `GET /admin/users` exponen el campo `islocal`; el registro devuelve `circulo_confianza_message`.
- No hay endpoint para que un usuario consulte sus propias zonas asignadas (solo se usan internamente en envíos y el admin ve los asignados).
- El cálculo de pertenencia es en Python (`O(zonas del departamento/ciudad × usuarios × vértices)`), no usa el índice GiST de `geom`.
- `GET /geo/geolocation-zones` y la respuesta de creación devuelven el `geojson` completo; con muchos polígonos el payload admin puede crecer.
- Las geocercas de entrega siguen siendo independientes: no leen ni escriben `geolocationzone`/`user_geolocation_zones`; solo usan `shipments.delivery_geofence` y sus propios endpoints.
