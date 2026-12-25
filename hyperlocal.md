# Zonas de ubicación (hyperlocal) — funcionamiento

| Campo | Valor |
|---|---|
| Solución | Envío Fácil / LastMile |
| Fecha | 25/12/2026 |
| Versión de referencia | 1.15.0 (`version.json`) |
| Alcance | Zonas de geolocalización por GeoJSON, departamento/ciudad, ubicación GPS de registro, `islocal` y Círculo de Confianza |

## Alcance y relación con las geocercas

Las **zonas de ubicación** son polígonos cargados desde archivos `.geojson`, asociados a un **departamento** y una **ciudad**. Se usan para validar la ubicación GPS de un usuario al registrarse y para el Círculo de Confianza al crear envíos.

No deben confundirse con las **geocercas de entrega**:

- Geocercas: `shipments.delivery_geofence`, endpoints `/geo/geofence`, `/geo/shipments/{id}/geofence`, `/geo/validate`, `store_shipment_geofence`, `point_in_shipment_geofence` y alarma `delivery_outside_geofence`. Solo comprueban la ubicación en la entrega.
- Zonas de ubicación: tablas `geolocationzone` y `user_geolocation_zones`. No leen ni escriben `delivery_geofence`, y las geocercas no leen ni escriben las tablas de zonas. Son dos flujos independientes.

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

| Tabla | Campos | Notas |
|---|---|---|
| `geolocationzone` | `id` UUID PK, `name` varchar(160), `filename` varchar(255), `department` varchar(120), `city` varchar(120), `geometry_type` varchar(20), `geojson` JSON, `created_by_id` FK `users.id` (`SET NULL`), `created_at`, `updated_at` | `department` y `city` definen el filtro de ubicación; índice por `created_at`; en PostgreSQL incluye `geom geometry(Geometry,4326)` con índice GiST |
| `user_geolocation_zones` | `user_id` FK `users.id` (`CASCADE`), `zone_id` FK `geolocationzone.id` (`CASCADE`), `assigned_at` | PK compuesta (`user_id`, `zone_id`) + índice por `zone_id` |
| `userRegistrationLocation` | `id` UUID PK, `user_id` único FK `users.id` (`CASCADE`), `latitude` numeric(10,7), `longitude` numeric(10,7), `accuracy_m` numeric(10,2), `captured_at`, `created_at` | Guarda el GPS del registro |
| `users.islocal` | Booleano `NOT NULL`, por defecto `false` | `true` si la ubicación de registro quedó dentro de una zona de su departamento/ciudad; `false` si no |

Migraciones relacionadas:

- `20261128_0036_user_registration_location.py`: crea `userRegistrationLocation`.
- `20261224_0027_geolocationzone.py`: crea `geolocationzone`, `user_geolocation_zones`, `geom` y su índice GiST en PostgreSQL.
- `20261225_0045_geolocation_zone_department_city_islocal.py`: agrega `department`, `city` y `users.islocal`; marca `islocal=true` para usuarios con asignaciones previas.
- `20261225_0046_version_history_trust_circle_zones.py`: registra la versión `1.14.0`.
- `20261225_0047_backfill_existing_zone_locations.py`: completa departamento/ciudad de las zonas existentes de `PuenteNacional.geojson` (`Santander / Puente Nacional`) y `Comuna10LaCandelarioMedellin.geojson` (`Antioquia / Medellín`).
- `20261225_0048_version_history_zone_location_backfill.py`: registra la versión `1.14.1`.
- `20261225_0049_version_history_zone_map_viewer.py`: registra la versión `1.15.0` (botón **Ver Mapa** y visor de zonas).

Modelos ORM: `backend/app/geo/models.py` (`GeolocationZone` con `department`/`city`, `UserGeolocationZone`) y `backend/app/auth/models.py` (`UserRegistrationLocation`, `AppUser.islocal`).

En producción (v1.14.1) existen dos zonas registradas con ubicación completa: **Puente Nacional** (`Santander / Puente Nacional`) y **Popular** (`Antioquia / Medellín`).

## 2. Backend

### Enrutamiento y endpoints de zonas

`backend/app/geo/router.py` se incluye en `backend/app/main.py` con prefijo `/api/v1`; las rutas reales quedan bajo `/api/v1/geo/...`:

| Método y ruta | Permiso | Función |
|---|---|---|
| `GET /api/v1/geo/geolocation-zones` | Solo administrador (`require_admin`) | Lista zonas con `department`, `city`, `geojson`, `assigned_count` y `assigned_users` |
| `POST /api/v1/geo/geolocation-zones` | Solo administrador | Crea una zona desde `multipart/form-data`: `file` (`.geojson`), `name` opcional, `department` y `city`; responde `201` |
| `GET /api/v1/geo/geolocation-zones/{zone_id}/users` | Solo administrador | Lista los usuarios asignados a una zona |

Validaciones del `POST`:

- Extensión `.geojson` obligatoria, archivo no vacío, máximo 10 MB (`413`) y JSON válido (`422`).
- Se aceptan y normalizan `Polygon`, `MultiPolygon`, `Feature`, `FeatureCollection` y `GeometryCollection`; se rechazan `Point`, `LineString`, etc. (`422`).
- Se validan coordenadas (`-180..180` longitud, `-90..90` latitud), se cierran anillos abiertos y se exige mínimo de 3 posiciones por anillo.
- Nombre: `name` del formulario; si falta, `properties.name|nombre|title|titulo`; si no, el nombre del archivo; por defecto `"Zona sin nombre"` (máximo 160 caracteres).
- Departamento y ciudad: `department` y `city` del formulario o, si faltan, `properties.department|departamento` y `properties.city|ciudad|municipio` del GeoJSON. El departamento debe pertenecer a `COLOMBIAN_DEPARTMENTS` (`canonical_department`); la ciudad debe tener 2 a 120 caracteres. Si faltan o son inválidos responde `422`.
- Comparación normalizada: sin tildes, mayúsculas ni espacios extra; `Bogotá` y `Bogotá D.C.` se consideran equivalentes (`normalize_city_key` en `backend/app/core/address_validation.py`).

### Creación de zona y asignación a usuarios existentes

`create_geolocation_zone` en `backend/app/geo/service.py`:

1. Normaliza el GeoJSON y resuelve departamento/ciudad (`_resolve_zone_location`).
2. Crea la fila en `geolocationzone` con `department`, `city` y el GeoJSON normalizado.
3. En PostgreSQL guarda `geom` con `ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(...),4326))` (`_store_geolocation_zone_geometry`). La columna `geom` se mantiene en base de datos, pero las comprobaciones de pertenencia en runtime usan el GeoJSON almacenado.
4. Ejecuta `assign_geolocation_zone_to_users`:
   - Consulta `userRegistrationLocation` junto con `users.address`.
   - Filtra primero por departamento y ciudad (parseando la dirección del usuario `"línea, ciudad, departamento"`).
   - Solo sobre los usuarios que coinciden en ubicación, valida el punto GPS contra el polígono (`_point_in_geojson_polygon`: soporta `Polygon`/`MultiPolygon`, huecos y puntos sobre el borde).
   - Inserta asignaciones faltantes en `user_geolocation_zones` y marca `users.islocal = true`.
5. Confirma la transacción y devuelve la zona con `assigned_users`.

### Registro de usuario y Círculo de Confianza

1. El frontend captura la dirección estructurada (departamento, ciudad, dirección) y la ubicación GPS (`RegistroUbicacion`); ambas son obligatorias.
2. `POST /api/v1/auth/register` recibe `address` (`"dirección, ciudad, departamento"`) y `registration_location` (`latitude`, `longitude`, `accuracy_m`, `captured_at`).
3. El backend valida la dirección con ciudad y departamento, crea el usuario y guarda `userRegistrationLocation`.
4. Extrae ciudad y departamento de la dirección con `parse_address_location`.
5. Ejecuta `_assign_registration_geolocation_zones`, que en una transacción anidada llama a `assign_geolocation_zones_for_user_location`:
   - Filtra las zonas existentes por departamento y ciudad normalizados (`_zone_matches_location`).
   - Si no hay zonas para ese departamento/ciudad, no hay asignación.
   - Para las zonas del departamento/ciudad, comprueba `(longitud, latitud)` contra cada polígono.
   - Si el punto está dentro de una o más zonas, inserta las asignaciones en `user_geolocation_zones` y devuelve los IDs coincidentes.
6. Marca `user.islocal = true` si hubo al menos una zona coincidente; en caso contrario `user.islocal = false`.
7. El registro se completa siempre; si falla la asignación de zonas o las tablas no existen, se registra el error pero no se revierte el alta (queda `islocal = false`).
8. La respuesta incluye `user.islocal` y `circulo_confianza_message`:
   - Dentro de zona: `"Círculo de Confianza: su actual ubicación esta dentro de una zona geografica incluida en la operación de Envío Fácil"`.
   - Fuera de zona: `"Círculo de Confianza: su actual ubicación no está dentro de una zona geografica incluida en la operación de Envío Fáci, algunas validaciones de seguridad (Comprobar ubicación local) no podrán realizarse."`.

El campo `islocal` también se expone en `GET /api/v1/auth/me`, `GET /api/v1/auth/profile` y `GET /api/v1/admin/users`.

### Uso en la creación de envíos (Círculo de Confianza)

En `POST /api/v1/shipments` (`backend/app/shipments/router.py`), cuando el destinatario es un usuario registrado activo con rol `destinatario`:

1. `_recipient_trust_zone_data` carga las zonas asignadas al destinatario (`get_user_geolocation_zones`). Si no tiene zonas, usa `userRegistrationLocation` como fallback.
2. Si hay zonas, ubicación de registro o `validate_delivery_location` activo, geocodifica la dirección destino con Nominatim para obtener el punto central.
3. Calcula `recipient_outside_trust_circle`:
   - Con zonas asignadas: el destino debe estar dentro de al menos una zona (`point_in_local_polygon`).
   - Sin zonas pero con ubicación de registro: círculo de 200 m con Haversine (`is_point_within_trust_circle`).
4. Si está fuera y `confirm_outside_trust_circle` es falso, responde `409` con el aviso de Círculo de Confianza y no crea el envío. El frontend lo captura como `RecipientOutsideTrustCircleError` y muestra el modal; al confirmar reenvía con `confirm_outside_trust_circle: true`.
5. Si se confirma, crea el envío y registra una alarma en `system_alarms`: prioridad `Alta`, tipo `recipient_outside_geolocation_zone`, con datos del destinatario, coordenadas destino y `zone_names`. Se consulta en Panel Admin → Alarmas (`GET /api/v1/admin/support/alarms`).

Notas:

- Si el destinatario no está registrado (invitado), no se valida Círculo de Confianza.
- Si Nominatim falla y `validate_delivery_location` está desactivado, solo se registra un warning y la validación de zona se omite.
- Las rutas multi-destinatario (`/api/v1/shipping-routes`) no aplican la validación de zonas; solo usan geocercas cuando están activas.

## 3. Frontend y enrutamiento

| Pieza | Ruta / ubicación | Función |
|---|---|---|
| Ruta del panel | `src/app/routes.tsx` → `/paneladmin` | `ProtectedRoute` solo rol `administrador`; página lazy |
| Navegación | `PanelAdminSidebar.tsx` | Subítem **Soporte → GeoEasy** (`data-nav="geoeasy-test"`) |
| Vista | `PanelAdminPage.tsx` | Estado interno `view = 'geoeasy-test'`; no tiene URL propia, al recargar `/paneladmin` vuelve a `dashboard` |
| Pantalla | `TestGeoEasy.tsx` | Pruebas manuales de GeoEasy; el paso 05 es la sección **geoJSON** |
| Parser cliente | `utils/geoeasyGeoJson.ts` | Valida extensión, tamaño ≤10 MB, JSON, tipos permitidos, coordenadas y anillos; extrae nombre, departamento, ciudad y estadísticas (`parseGeoJsonPayload`, `parseGeoJsonFile`) |
| Mapa de creación | `GeoJsonZoneMapModal.tsx` | Modal fullscreen con Leaflet + OpenStreetMap; dibuja el polígono y permite editar nombre, departamento y ciudad antes de crear |
| Visor de zona | `GeoJsonZoneViewerModal.tsx` | Modal fullscreen abierto con el botón **Ver Mapa** de cada zona creada; muestra el polígono, departamento, ciudad, asignados y fecha |
| Servicio API | `src/services/auth/geo.ts` | `getGeolocationZones` y `createGeolocationZone(session, file, name, department, city)` |
| Registro GPS | `src/features/registro/components/RegistroUbicacion.tsx` | Captura GPS obligatoria en el paso de contacto |
| Modal Círculo de Confianza | `src/features/registro/components/CirculoConfianzaModal.tsx` | Muestra el mensaje de bienvenida o advertencia según `islocal`; al pulsar **Continuar** navega a login o home |
| Modal círculo en envío | `src/features/creacionsolicitudentrega/pages/CreacionSolicitudEntregaPage.tsx` | Aviso y confirmación para crear envío fuera de zona |

Flujo UI al crear una zona:

1. Admin entra a `/paneladmin` → **Soporte → GeoEasy**; al montar se ejecutan `GET /geo/config` y `GET /geo/geolocation-zones`.
2. Selecciona un `.geojson`; el cliente lo parsea, extrae nombre/departamento/ciudad si vienen en `properties`, abre `GeoJsonZoneMapModal` y preselecciona los valores válidos.
3. El modal muestra el polígono; el admin completa o cambia **Departamento** y **Ciudad** (selects basados en `COLOMBIA_DEPARTMENTS`) y el nombre. Guardar permanece deshabilitado hasta tener los tres datos.
4. Al guardar se envía `file`, `name`, `department` y `city` a `POST /api/v1/geo/geolocation-zones`.
5. La respuesta trae `assigned_count` y `assigned_users`; se muestra “Zona creada: …” con hasta 5 usuarios asignados y el total, y la zona se agrega a la lista “Zonas de geolocalización creadas” con departamento, ciudad, archivo, tipo, asignados y fecha.
6. Cada zona de la lista incluye el botón **Ver Mapa**, que abre `GeoJsonZoneViewerModal` en modal fullscreen con el mapa Leaflet del polígono guardado y el resumen de la zona.
7. El botón **Actualizar** vuelve a consultar la lista.

Flujo UI al registrarse:

- La dirección se captura con el componente `Location` (departamento/ciudad/dirección) y el GPS con `RegistroUbicacion`.
- Al recibir la respuesta de `POST /auth/register`, `RegistroPage` muestra `CirculoConfianzaModal` con el mensaje exacto y el ícono de éxito (`islocal=true`) o advertencia (`islocal=false`).
- Al pulsar **Continuar** navega a `/login` (si hay doble opt-in/validación de correo) o a `/app/home`; el registro ya quedó guardado con `islocal`.

## 4. Catálogos y datos que no son estas zonas

- **País/ciudad (BD):** tablas `countries` y `cities`; endpoints públicos `GET /api/v1/locations/countries` y `GET /api/v1/locations/cities?country_code=CO` (`backend/app/locations/router.py`). Se usan en registro, perfil, configuración y edición de usuarios del panel (`src/services/locations.ts`).
- **Localidades/barrios (solo frontend):** `src/features/location/data/localidades.ts` y `Location.tsx` usan datos estáticos de Bogotá, Medellín, Cali, Barranquilla, Cartagena y Bucaramanga. Son UX de direcciones; no se guardan como zonas ni intervienen en la asignación.

## 5. Pruebas

- `backend/tests/test_geolocation_zones.py` (8 tests): pertenencia a polígono; creación con asignación a usuarios del mismo departamento/ciudad; filtro por departamento/ciudad al crear zona; asignación de nuevos usuarios; API crear/listar/usuarios con departamento/ciudad; rechazo de archivo inválido y de zona sin departamento/ciudad válidos; registro dentro/fuera de zona con mensajes e `islocal`; y registro con coordenadas dentro del polígono pero con departamento/ciudad distintos (no asigna ni marca local).
- `backend/tests/test_registration_location.py` (3 tests): ubicación obligatoria y rangos.
- `backend/tests/test_shipping_routes.py`: Círculo de Confianza (409 sin confirmar, 201 confirmado con alarma, 201 dentro sin alarma) sobre `POST /api/v1/shipments`.
- `backend/tests/test_geo_easy.py`: carga y validación de `PuenteNacional.geojson` con `setLocalPolygon`.
- No hay prueba E2E Playwright específica de la sección geoJSON/GeoEasy.
- Al 25/12/2026 la suite backend completa pasa (`345 tests`, 2 omitidos) y `npm run typecheck` / `npm run build` pasan.

## 6. Limitaciones y mantenimiento

- Solo existe crear/listar/ver usuarios de zona; **no hay** endpoints para editar, eliminar, desasignar o recalcular zonas. Las zonas de Puente Nacional y Medellín creadas antes de la versión 1.14.0 fueron completadas por la migración `20261225_0047`; cualquier otra zona antigua con `department`/`city` vacíos no coincidirá con el filtro hasta que se cree de nuevo con esos datos.
- La asignación ocurre solo al crear una zona y al registrarse un usuario; si la ubicación cambia o se crea un usuario por admin, no se recalcula automáticamente (`islocal` queda `false` por defecto en altas administrativas).
- No hay endpoint para que un usuario consulte sus propias zonas asignadas (se usan internamente en envíos y el admin ve los asignados).
- El cálculo de pertenencia es en Python (`O(zonas del departamento/ciudad × usuarios × vértices)`), no usa el índice GiST de `geom`.
- `GET /geo/geolocation-zones` y la respuesta de creación devuelven el `geojson` completo; con muchos polígonos el payload admin puede crecer.
- `ModeloDB/modeloDB.md` es anterior a estas tablas (revisión `20261125_0025`); no las documenta todavía.
