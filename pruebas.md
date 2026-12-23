# Plan de pruebas — Proceso completo de un envío y liquidación de tarifas

| Campo | Valor |
|---|---|
| Documento | Plan de pruebas funcionales, integrales y de cobros |
| Versión | 1.0 |
| Fecha | 20/12/2026 |
| Alcance | Registro/autenticación, solicitud de envío, subasta, recogida, tránsito, entrega, devolución, incidentes, rutas, recibos, chat, tracking, notificaciones, administración, tarifas, comisiones y cuentas de cobro |
| Entornos | Local (`http://localhost:5173` + API `http://localhost:8000/api/v1`) y producción controlada (`https://enviofacil.tech` + `/api/v1`) |
| Actores | Visitante, Remitente, Transportista, Receptor, Administrador y Sistema (API, correo, archivos, base de datos) |
| Resultado | `[ ]` Pendiente · `[x]` Aprobado · `[!]` Falló · `[B]` Bloqueado |

> **Seguridad de la prueba:** no escribir contraseñas, tokens, secretos SMTP ni datos personales reales en este documento ni en las evidencias. Usar variables de entorno, cuentas de prueba dedicadas y correos controlados. No ejecutar pruebas destructivas sobre datos reales de producción sin autorización.

---

## 1. Objetivo y criterios de aceptación

Validar de extremo a extremo cada actividad del proceso de un envío, verificando:

1. Que cada actor solo pueda realizar las acciones de su rol y que las transiciones de estado sean correctas e idempotentes.
2. Que la información del envío, evidencias, documentos, recibos y notificaciones se persistan y sean consultables.
3. Que las tarifas de comisión de flete y los servicios VAS se liquiden correctamente en las cuentas de los usuarios Premium, respetando topes libres configurables, asignaciones, TRM y estados de cuenta.
4. Que los cobros aparezcan en el recibo del envío y en el **Panel Admin → Cobros** (maestro-detalle), y que se pueda generar y enviar la **cuenta de cobro por email** al actor respectivo.
5. Que los flujos alternos (pago en recogida, contra entrega, receptor no registrado, devolución, incidente, rutas grupales) no rompan saldos, estados ni recibos.

**Criterio de salida:** todas las actividades críticas (`REM`, `TRA`, `REC`, `ADM`, `TAR`) aprobadas; los flujos alternos aprobados o con desviación documentada, mitigada y aceptada; saldos y cobros conciliados contra los recibos y el panel administrativo.

---

## 2. Convenciones y herramientas de verificación

### 2.1 Estados de resultado

- `[ ]` Pendiente.
- `[x]` Aprobado: coincide con el resultado esperado y hay evidencia.
- `[!]` Falló: diferencia reproducible; registrar pasos, respuesta y evidencia.
- `[B]` Bloqueado: no se puede ejecutar por falta de dato, permiso, correo o entorno.

### 2.2 Cómo verificar cada actividad

| Medio | Uso | Qué registrar como evidencia |
|---|---|---|
| **UI** | Navegar por la pantalla indicada y observar mensajes, estados, botones y datos | Captura o ruta + texto observado (sin tokens) |
| **API** | Revisar solicitud/respuesta en DevTools → Network o con `curl`/Postman | Método, ruta, código HTTP, campos relevantes (sin `Authorization`) |
| **BD** | Consulta SQL de solo lectura a PostgreSQL | Sentencia y filas/valores relevantes (`id`, estado, montos, fechas) |
| **EMAIL** | Bandeja de entrada/SPAM del destinatario de prueba | Remitente, asunto, enlaces, destinatario y adjuntos |
| **PDF** | Abrir recibo/cuenta de cobro y revisar texto/tablas | Nombre del archivo y campos verificados |
| **AUDIT** | Revisar log de auditoría del backend para acciones administrativas | Acción, resultado, IDs y fecha |

### 2.3 Variables y datos de prueba

| Variable / dato | Ejemplo / criterio |
|---|---|
| `API` | `http://localhost:8000/api/v1` o `https://enviofacil.tech/api/v1` |
| `TOKEN` | Token de sesión del actor; obtenerlo por login; **no documentarlo** |
| `SHIPMENT_ID` | UUID del envío creado en la prueba |
| `ROUTE_ID` / `RECIPIENT_ID` | UUID de ruta y parada para pruebas grupales |
| `SETTLEMENT_ID` | UUID de una liquidación en `commission_settlements` |
| `REM-PREMIUM` / `REM-FREEMIUM` | Remitente con cuenta Premium / Freemium |
| `TRA-PREMIUM` / `TRA-FREEMIUM` | Transportista con cuenta Premium / Freemium |
| `REC-PREMIUM` / `REC-FREEMIUM` | Receptor registrado con cuenta Premium / Freemium |
| `ADMIN` | Administrador con permisos `transaction:read_all`, `rate:manage`, `user:manage` |
| `RECEPTOR-NO-REG` | Nombre/documento/teléfono de receptor sin cuenta para `entregar-tercero` |
| `TRM-PRUEBA` | TRM configurada de prueba (ej.: `4000` COP/USD), registrada antes de liquidar |
| Archivos | PDF/JPG/PNG/DOC/XLS de prueba dentro de 10 MB; documentos con número de al menos 3 caracteres |
| Fotos | Imágenes PNG/JPG/WEBP pequeñas; hasta 5 fotos por confirmación de recepción |

### 2.4 Consultas base de solo lectura

```sql
-- Identidad y estado del envío
SELECT id, estado, remitente_id, transportador_id, destinatario_id,
       precio_aceptado, moneda, created_at, updated_at, deleted_at
FROM shipments WHERE id = '<SHIPMENT_ID>';

-- Preferencias de pago
SELECT payment_timing, payment_method, payment_provider
FROM shipment_contact WHERE shipment_id = '<SHIPMENT_ID>';

-- Historial de estados / timeline
SELECT from_status, to_status, operation, actor_id, occurred_at, observation
FROM shipment_status_history
WHERE shipment_id = '<SHIPMENT_ID>' ORDER BY occurred_at;

-- Liquidaciones y detalle de tarifas
SELECT id, user_id, charge_kind, vas_service, payment_timing, event,
       total_amount, currency, status, settled_at
FROM commission_settlements WHERE shipment_id = '<SHIPMENT_ID>' ORDER BY settled_at;

SELECT settlement_id, tariff_name, tariff_type, tariff_value, applied_amount, currency
FROM commission_settlement_items
WHERE settlement_id IN (SELECT id FROM commission_settlements WHERE shipment_id = '<SHIPMENT_ID>');

-- Usos VAS y topes libres aplicados
SELECT service, sequence, free_limit, billable, tariff_name, amount, currency, settlement_id
FROM commission_vas_usages WHERE shipment_id = '<SHIPMENT_ID>' ORDER BY service, sequence;

-- Cuentas de comisión
SELECT user_id, currency, balance, status FROM commission_accounts
WHERE user_id IN (<REM_ID>, <TRA_ID>, <REC_ID>);

-- Configuración de tarifas y topes libres
SELECT elem->>'name' AS tarifa, elem->>'freeLimit' AS tope_libre, elem->>'value' AS valor
FROM rate_management_settings,
     jsonb_array_elements(state::jsonb->'data'->'personal'->'premium'->'vas') elem;
```

> Ajustar `personal`/`empresarial` y `premium`/`freemium` al usuario probado. En local puede usarse SQLite/PostgreSQL según configuración del `.env`.

---

## 3. Flujo macro y estados esperados

```text
EN_PUJA
  └─ remitente acepta puja ─────────────────────────────► PENDIENTE_RECOGIDA
       └─ transportista confirma recogida con QR ───────► EN_TRANSITO
            ├─ receptor confirma recepción ─────────────► ENTREGADO ──► CERRADO
            ├─ transportista entrega a tercero ─────────► ENTREGADO ──► CERRADO
            ├─ receptor rechaza (devolución) ───────────► DEVOLUCION
            │    └─ transportista acepta devolución ────► DEVOLUCION_EN_TRANSITO
            │         └─ remitente recibe devolución ──► DEVOLUCION_RECIBIDA ──► CERRADO
            └─ incidente reportado ─────────────────────► INCIDENTE / NO_ENTREGADO
```

Verificar en cada transición: `shipments.estado`, `shipment_status_history`, `timeline`, dashboard del rol, notificaciones y recibo.

---

## 4. Preparación del entorno y datos

| ID | Actividad | Cómo ejecutar / datos | Cómo chequear | Resultado esperado | Evidencia / resultado |
|---|---|---|---|---|---|
| PRE-01 | Cuentas de prueba por rol y tipo de cuenta | Crear/verificar `REM-PREMIUM`, `REM-FREEMIUM`, `TRA-PREMIUM`, `TRA-FREEMIUM`, `REC-PREMIUM`, `REC-FREEMIUM`, `ADMIN`; verificar correos controlados | Admin → Usuarios; `GET /api/v1/admin/users`; `SELECT id,email,role,account_type_id,is_active FROM users` | Cuentas activas, roles y tipos de cuenta correctos; correos accesibles para recibir enlaces y cuentas de cobro | `[ ]` |
| PRE-02 | Configurar tarifas y topes libres de prueba | Admin → Gestión Tarifas: asignar tarifas de comisión/VAS a los Premium; configurar `Tracking del envío`, `Tracking Envío Adicional`, `Gestión de documentos adjuntos`, `Evidencia de envío`; topes libres `2` (y `0` para adicional); TRM `4000` | UI Tarifas; `GET /api/v1/admin/rates`; `PUT /api/v1/admin/rates`; consulta SQL de tarifas | Configuración guardada, recargable en otro navegador y persistida en `rate_management_settings.state`; aparece `freeLimit` por tarifa | `[ ]` |
| PRE-03 | Verificar servicios base y correo | `GET /api/v1/health`; revisar estado de API/BD/almacenamiento; confirmar `EMAIL_ENABLED`/SMTP en entorno de prueba o producción controlada | Healthcheck; envío de correo de prueba desde Admin/Configuración; revisar bandeja | API `200`, login operativo, correos llegando (incluida carpeta SPAM si aplica) | `[ ]` |
| PRE-04 | Preparar evidencia y limpieza | Definir carpeta temporal de evidencias y datos de prueba; no reutilizar envíos de pruebas previas salvo para regresión | Lista de IDs de prueba; revisar que no haya envíos abiertos duplicados | Datos identificables y trazables; no se contamina producción con datos reales | `[ ]` |

---

## 5. Actividades transversales de acceso y cuenta (todos los actores)

| ID | Actividad | Cómo ejecutar / datos | Cómo chequear | Resultado esperado | Evidencia / resultado |
|---|---|---|---|---|---|
| AUT-01 | Registro de usuario | Registro desde `/registro` o `/guestregistration`; probar remitente, transportista y receptor; validar campos obligatorios, dirección, ciudad y datos de empresa/vehículos según rol | UI; `POST /api/v1/auth/register`; consulta `SELECT ... FROM users`; correo de confirmación | `201`; usuario creado con rol/tipo de cuenta correctos; evento `UserRegistered`; correo de verificación (si doble opt-in activo); cuenta de comisión creada | `[ ]` |
| AUT-02 | Confirmación/cancelación de registro | Abrir enlace del correo de confirmación; probar enlace inválido/expirado y cancelación | Bandeja de entrada; enlace `/api/v1/auth/confirm-email?token=...`; login antes/después | Antes de confirmar no permite login si doble opt-in activo; tras confirmar `is_verified=true` y permite login; cancelación desactiva el registro | `[ ]` |
| AUT-03 | Login, selección de perfil y logout | Iniciar sesión con usuario de un rol y con usuario multiperfil; elegir perfil; cerrar sesión | UI `/login` y `/cierresesion`; `POST /api/v1/auth/login`, `POST /api/v1/auth/select-profile`, `POST /api/v1/auth/logout`; `GET /api/v1/auth/me` | Token de sesión válido; perfil seleccionado redirige a `/paneladmin` (admin) o `/app/home` (otros); logout invalida sesión y redirige a login | `[ ]` |
| AUT-04 | Recuperación y cambio de contraseña | Solicitar recuperación (`/recuperar-password`), abrir enlace del correo, definir nueva clave; probar cambio autenticado (`/cambioclave`) | Correo recibido; `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password`; login con clave nueva y rechazo de clave anterior | Enlace funcional y de un solo uso; nueva clave permite login; clave anterior falla; token inválido/expirado rechazado | `[ ]` |
| AUT-05 | Perfil, foto y vehículos | Editar nombre, teléfono, empresa, dirección/ciudad y foto; transportista crea/edita/elimina vehículo | UI `/app/perfil`; `GET/PATCH /api/v1/auth/profile`; `GET/POST/PUT/DELETE /api/v1/auth/profile/vehicles`; recarga de página | Cambios persistidos y visibles en sesión/dashboards; validaciones de dirección/teléfono; vehículos reflejados en pujas | `[ ]` |
| AUT-06 | Restricciones de acceso | Intentar abrir rutas de otro rol (p. ej. remitente en `/paneladmin`, transportista en `/app/crear`, receptor en `/app/pujar-flete`) y llamar APIs de otro rol con `TOKEN` | Navegación directa por URL; peticiones API con token de rol incorrecto | Redirección/ocultamiento en UI y `403`/`401` en API; nunca se muestran datos de otro usuario | `[ ]` |

---

## 6. Actividades del Remitente

| ID | Actividad | Cómo ejecutar / datos | Cómo chequear | Resultado esperado | Evidencia / resultado |
|---|---|---|---|---|---|
| REM-01 | Crear solicitud de envío individual `contra_entrega` + efectivo | En `/app/crear` (o `/creacionsolicitudentrega`) completar origen, destino, destinatario registrado, descripción, peso, dimensiones, valor declarado, prioridad, fecha; forma de pago `contra_entrega`, método `efectivo`; adjuntar 0–2 documentos; enviar | UI; `POST /api/v1/shipments`; `GET /api/v1/shipments/visible`; SQL `shipments`, `shipment_contact`, `shipment_status_history` | `201`; envío en `EN_PUJA`; contacto con `payment_timing=contra_entrega`, `payment_method=efectivo`; aparece en dashboard del remitente y en disponibles del transportista; historial inicial `EN_PUJA` | `[ ]` |
| REM-02 | Crear solicitud `pago_recogida` + transferencia | Repetir REM-01 con `pago_recogida`, método `transferencia` y proveedor (`nequi`/`daviplata`/`otros`). Probar también envío sin proveedor | UI: mensaje de campo obligatorio; `POST /api/v1/shipments`; SQL `shipment_contact`; recibo posterior | Sin proveedor: error de validación (`422`/mensaje UI). Con proveedor: datos persistidos exactos; en dashboard/recibo se muestra “Pago en recogida” y medio/proveedor | `[ ]` |
| REM-03 | Gestionar documentos adjuntos del envío | En creación o al adjuntar a envío existente subir documentos válidos: 1.º, 2.º, 3.º y 4.º; probar extensión inválida, archivo vacío, >10 MB y nombre/número inválido; verificar tope técnico 50 | UI `UploadFiles`/adjuntos; `POST /api/v1/shipments/{id}/attachments`; `GET /api/v1/shipments/{id}/attachments`; SQL `shipment_attachments`, `commission_vas_usages`, `commission_settlements`, `commission_accounts`; recibo | Archivos válidos guardados con nombre estándar; inválidos rechazados sin modificar envío ni saldo; los 2 primeros documentos no generan cargo VAS; desde el 3.º se liquida la tarifa `Gestión de documentos adjuntos` por archivo al remitente Premium; ver detalle en TAR-05 | `[ ]` |
| REM-04 | Consultar dashboard, envíos y timeline | Abrir dashboard del remitente, buscar/filtrar envíos por estado, abrir detalle y timeline; abrir `/timeline` o `/seguimiento` para el envío | UI `/app/home`, `/timeline`, `/seguimiento?shipmentId=...`; `GET /api/v1/shipments/visible`; `GET /api/v1/shipments/{id}/timeline`; `GET /api/v1/shipments/{id}/receipt` | Solo ve sus envíos; estados, datos y timeline completos; no ve envíos de otros remitentes; el tracking cuenta consultas (ver REM-12/TAR-04) | `[ ]` |
| REM-05 | Recibir y revisar pujas | Con `TRA-PREMIUM` y `TRA-FREEMIUM` crear ofertas sobre el envío; en remitente abrir `/app/pujas` o detalle del envío; revisar monto, moneda, tiempo, servicios, nota, vehículos del transportista y resumen | UI “Ver pujas”; `GET /api/v1/shipments/{id}/bids`, `GET /api/v1/shipments/{id}/bids/summary`, `GET /api/v1/bids/{bid_id}/vehicles`; SQL `bids` | Pujas visibles con sus datos y estados `OFRECIDA`; solo el remitente del envío puede consultar; resumen de conteo/promedio coherente | `[ ]` |
| REM-06 | Aceptar una puja | Seleccionar puja y aceptar; repetir con misma `Idempotency-Key`; intentar aceptar puja vencida/ajena o propia (mismo correo) | UI Puja; `POST /api/v1/bids/{bid_id}/accept`; SQL `bids`, `shipments`, `shipment_status_history`, `chat_messages` | Envío pasa a `PENDIENTE_RECOGIDA`; `transportador_id`, `precio_aceptado` y `moneda` asignados; puja aceptada; demás pujas `RECHAZADA`; mensaje de chat “Se ha asignado el transportador”; reintento idempotente no duplica efectos; puja ajena/vencida/propia rechazada | `[ ]` |
| REM-07 | Registrar evidencia de recogida | Con envío `PENDIENTE_RECOGIDA`, abrir flujo de recogida/QR; capturar foto y ubicación GPS; probar sin foto o sin GPS; intentar que otro rol lo haga | UI flujo de recogida; `POST /api/v1/shipments/{id}/evidencia-recogida`; `DELETE .../evidencia-recogida`; SQL `shipments.recogida_evidencia_at/lat/long`, `shipment_attachments.kind=foto_recogida` | Solo remitente/admin puede registrar; sin foto/GPS se rechaza; con datos se guarda evidencia y ubicación; no se emite QR de recogida sin evidencia | `[ ]` |
| REM-08 | Emitir/compartir/renovar QR de recogida | Emitir QR de recogida (`POST /api/v1/shipments/{id}/pickup-qr`); revisar token/expiración; probar refresh; compartir enlace/QR con transportista; intentar usar token vencido o de otro envío | UI QR generado; API; SQL `shipments.pickup_qr_token_hash/expires_at/used_at`; consola/red del navegador | QR se muestra/comparte; token no se guarda en claro; expiración y un solo uso; sin evidencia no se emite; token inválido/vencido rechazado en recogida | `[ ]` |
| REM-09 | Validar recogida y registrar observación | Cuando transportista confirme recogida (`EN_TRANSITO`), remitente valida recogida (`POST /validar-recogida`) y opcionalmente guarda observación (`POST /observacion-recogida`); probar estado incorrecto | UI/dashboard; API; SQL `shipments.pickup_validated_at`, `shipment_status_history.observation` | Validación cambia `pickup_validated_at` y notifica; observación queda visible en timeline/recibo; validar en estado distinto es rechazado; solo remitente/admin | `[ ]` |
| REM-10 | Crear y gestionar ruta multi-destinatario | Con remitente Premium/empresarial (según regla vigente) crear ruta en `/app/ruta` o `/app/multiplecargo`; agregar destinatarios, paquetes y adjuntos; guardar borrador, publicar, recibir pujas, aceptar puja; consultar `/app/rutas` y recibo de parada | UI; `POST /api/v1/shipping-routes`, `POST /{route_id}/recipients`, `POST /{route_id}/publish`, `GET/POST /{route_id}/bids`, `POST /{route_id}/bids/{bid_id}/accept`, `GET /{route_id}/recipients/{recipient_id}/receipt(.pdf)`; SQL `shipping_routes`, `shipping_route_recipients`, `shipping_route_packages`, `shipping_route_bids` | Ruta borrador/publicada en `EN_PUJA`; paquetes creados como envíos con contacto de pago heredado; pujas por ruta; aceptación asigna transportador/precios por paquete y pasa a `PENDIENTE_RECOGIDA`; recibo de ruta coerente; remitente sin Premium bloqueado según validación | `[ ]` |
| REM-11 | Recibir devolución y cerrar envío | Tras devolución aceptada por transportista (`DEVOLUCION_EN_TRANSITO`) leer QR de entrega de devolución y confirmar recepción (`POST /recibir-devolucion`); luego cerrar envío (`POST /cerrar`). Probar cerrar envío `ENTREGADO` | UI dashboard remitente (Recibir devolución/Cerrar envío); API; SQL `shipment_returns`, `shipments.estado`; recibo | Recepción pasa a `DEVOLUCION_RECIBIDA`; cierre pasa a `CERRADO`; operaciones nuevas (adjuntos/acciones) bloqueadas; solo remitente/admin; idempotencia | `[ ]` |
| REM-12 | Consultar tracking, chat, notificaciones y calificar | Abrir `/seguimiento?shipmentId=...` varias veces; enviar/leer mensajes en chat; abrir `/notificaciones`; calificar transportista desde recibo | UI; `POST /api/v1/shipments/{id}/tracking-query`; `GET/POST /api/v1/shipments/{id}/messages`; `GET /api/v1/notifications`; `POST /api/v1/shipments/{id}/rating`; SQL `commission_vas_usages` | Tracking muestra timeline/mapa; consultas 1–2 libres y 3.ª+ cobradas (TAR-04); chat y notificaciones funcionan; calificación válida una sola vez por actor/envío y actualiza promedio | `[ ]` |

---

## 7. Actividades del Transportista

| ID | Actividad | Cómo ejecutar / datos | Cómo chequear | Resultado esperado | Evidencia / resultado |
|---|---|---|---|---|---|
| TRA-01 | Gestionar perfil y vehículos | Completar perfil, foto, empresa/teléfono si aplica; agregar/editar/eliminar vehículos con placa, capacidad, modelo, conductor y ayudante | UI `/app/perfil`; `GET/PATCH /api/v1/auth/profile`; `GET/POST/PUT/DELETE /api/v1/auth/profile/vehicles`; recarga | Datos y vehículos persistidos; se muestran al remitente al revisar puja; validaciones de placa/campos funcionan | `[ ]` |
| TRA-02 | Explorar envíos disponibles y pujar | En `/app/home` o `/app/pujar-flete` buscar envíos `EN_PUJA`; probar filtros; pujar con monto, moneda, tiempo, servicios y nota; intentar pujar dos veces el mismo envío, en envío propio o con cuenta bloqueada | UI Pujar flete; `GET /api/v1/shipments/available`; `POST /api/v1/bids`; SQL `bids`, `users.bids_blocked` | Envío visible si está disponible y no es propio; puja creada `OFRECIDA`; duplicado rechazado `409`; cuenta bloqueada no puede pujar/no lista; monto y moneda válidos; aparece en “Mis pujas” | `[ ]` |
| TRA-03 | Retirar puja | Retirar una puja propia en estado `OFRECIDA`; probar retirar puja ajena o ya aceptada/rechazada | UI Mis pujas; `DELETE /api/v1/bids/{bid_id}`; SQL `bids` | Puja propia vigente se retira; ajena (`403`) o no vigente (`409`) rechazada; no se afecta el envío | `[ ]` |
| TRA-04 | Consultar asignación, chat y dashboard | Tras aceptación de puja, abrir dashboard transportista, ver envío asignado, chat y notificaciones; verificar detalle de envío y datos de pago del receptor/remitente | UI `/app/home`, `/app/chat`, `/notificaciones`; `GET /api/v1/shipments/visible`; `GET /api/v1/chat/conversations`; SQL `shipments.transportador_id` | Envío en `PENDIENTE_RECOGIDA` asignado al transportista; mensaje de asignación en chat; solo participantes acceden al chat/detalle | `[ ]` |
| TRA-05 | Confirmar recogida individual con QR | Con evidencia del remitente y QR vigente, escanear/pegar QR y confirmar recogida (`POST /api/v1/shipments/{id}/recoger`); probar token incorrecto/vencido/reutilizado, transportista incorrecto y sin evidencia | UI escaneo/QR; API; SQL `shipments.estado`, `pickup_qr_used_at`, `shipment_status_history`, `shipment_attachments` | Estado pasa a `EN_TRANSITO`; `hora_recogida_real` y `pickup_qr_used_at` seteados; historial registrado; QR de un solo uso; rechazos `403/409`; reintento válido idempotente; se liquida comisión de flete si `pago_recogida` (TAR-02) | `[ ]` |
| TRA-06 | Rutas: pujar, aceptar y operar paquetes | En `/app/rutas?view=assigned`/disponibles ver rutas `EN_PUJA`; crear puja de ruta por viajes/entregas; remitente acepta; ejecutar acciones de paquete `RECOGER`, `ENTREGAR`, `INCIDENTE` cuando corresponda | UI Rutas; `GET /api/v1/shipping-routes/available`, `POST /{route_id}/bids`, `POST /{route_id}/bids/{bid_id}/accept`, `POST /{route_id}/packages/action`; SQL `shipping_route_bids`, `shipping_route_bid_deliveries`, `shipping_route_bid_trips`, `shipments.estado` | Puja de ruta válida; aceptación asigna transportador y precios; acciones solo permitidas en estado correcto y por transportista asignado/admin; transiciones y recibo de ruta correctos; comisiones de flete por paquete liquidadas al recoger/entregar según pago (TAR-02/03) | `[ ]` |
| TRA-07 | Confirmar recogida grupal por QR de parada | Con ruta en `PENDIENTE_RECOGIDA`, tras evidencia de todos los paquetes de la parada, solicitar QR de parada a remitente y confirmar recogida grupal (`POST /api/v1/shipments/recoger-grupal`) | UI escaneo grupal; API; SQL `shipping_routes`, `shipping_route_recipients.pickup_qr_*`, `shipments` | Todos los paquetes seleccionados pasan a `EN_TRANSITO`; QR de parada de un solo uso; paquetes ajenos a la parada rechazados; comisiones por paquete liquidadas según corresponda (TAR-02) | `[ ]` |
| TRA-08 | Entrega a receptor no registrado (tercero) | En envío `EN_TRANSITO` con `receptor_no_registrado=true`, usar flujo `EntregaTercero`: nombre, documento, teléfono, parentesco, observación, latitud/longitud, firma y foto; probar campos faltantes y envío con receptor registrado | UI dashboard transportista; `POST /api/v1/shipments/{id}/entregar-tercero`; SQL `shipments.estado`, `tercero_*`, `hora_entrega_real`, `shipment_attachments`; recibo | Estado `ENTREGADO`; datos de tercero y evidencias guardados; solo transportista asignado/admin; sin firma/foto/ubicación rechazado; receptor registrado rechaza esta vía; foto adicional puede generar VAS de evidencia (TAR-06) | `[ ]` |
| TRA-09 | Aceptar devolución y entregar devolución al remitente | Cuando receptor rechaza (`DEVOLUCION`), escanear QR de devolución del receptor y aceptar (`POST /aceptar-devolucion`); luego generar QR de entrega de devolución (`POST /devolucion-entrega-qr`); remitente recibe (`POST /recibir-devolucion`) | UI devolución; API; SQL `shipment_returns` (`accepted_at`, `delivery_qr_generated_at`, `received_at`), `shipments.estado` | Aceptación pasa a `DEVOLUCION_EN_TRANSITO`; QR de entrega generado; recepción del remitente pasa a `DEVOLUCION_RECIBIDA`; QR inválido/vencido/reutilizado rechazado; solo transportista asignado/remitente según paso | `[ ]` |
| TRA-10 | Reportar / gestionar incidente | En envío asignado reportar incidente con tipo, categoría, severidad, descripción, ubicación, acciones y foto; verificar correo a remitente/destinatario, estado `INCIDENTE`/`NO_ENTREGADO`, notificación y soporte admin; revisar reenvío de correo | UI incidencia/dashboard; `POST /api/v1/shipments/{id}/incidents` (según flujo), `PATCH/POST` de soporte/reenvío; SQL `shipment_incidents`, `shipment_status_history`, `shipment_attachments`; bandeja de correo | Incidente persistido con evidencia y correo enviado/registrado; estado y timeline actualizados; notificaciones visibles; remitente/transportista no autorizado rechazado; reenvío no duplica incidente | `[ ]` |
| TRA-11 | Chat, tracking y notificaciones | Enviar mensajes con/sin adjuntos al remitente/receptor; abrir tracking; marcar notificaciones leídas; intentar acceder a chat/envío ajeno | UI `/app/chat`, `/seguimiento`, `/notificaciones`; APIs de chat, timeline, notificaciones; SQL `chat_messages`, `chat_message_reads` | Mensajes y adjuntos persistidos/visibles solo a participantes; tracking funciona y contabiliza consultas (TAR-04); notificaciones se leen y no desaparecen para el otro actor; accesos ajenos `403` | `[ ]` |

---

## 8. Actividades del Receptor

| ID | Actividad | Cómo ejecutar / datos | Cómo chequear | Resultado esperado | Evidencia / resultado |
|---|---|---|---|---|---|
| REC-01 | Acceso al dashboard de receptor | Iniciar sesión con `REC-PREMIUM`/`REC-FREEMIUM`; abrir `/app/home`; revisar pestañas/filtros y envíos asignados | UI dashboard receptor; `GET /api/v1/shipments/visible`; SQL `shipments.destinatario_id` | Ve únicamente envíos donde es destinatario; estado, pagos y acciones disponibles correctos; no ve paquetes de otros receptores | `[ ]` |
| REC-02 | Abrir confirmación de recepción desde QR | Escanear/usar QR de entrega del transportista; abrir `/confirmacionrecepcion`; probar acceso de rol no receptor o sin QR/vigencia | UI QR/confirmación; `POST /api/v1/shipments/{id}/entregar`; validación de `delivery_qr_generated_at`; SQL `shipments` | Solo receptor registrado/admin puede confirmar; QR vencido rechazado (`409`); enlace/carga muestra envío correcto; no se modifica estado al solo abrir | `[ ]` |
| REC-03 | Confirmar recepción con checklist, firma y fotos | En `/confirmacionrecepcion`: marcar todos los checks, dibujar/exportar firma obligatoria, observación opcional y adjuntar 0, 1, 2, 3, 4 o 5 fotos; confirmar; repetir envío ya entregado/idempotencia | UI; `POST /api/v1/shipments/{id}/entregar` con `checklist`, `signature_data_url`, `photo_data_urls`, `delivery_qr_generated_at`; SQL `shipments.estado`, `shipment_attachments` (`firma`, `foto`), `commission_vas_usages`, `commission_settlements` | Checklist incompleto o sin firma rechazado (`422`); con datos válidos pasa a `ENTREGADO`; firma y fotos guardadas; fotos 1–2 libres y 3.ª+ generan VAS `Evidencia de envío` (TAR-06); idempotencia no duplica chat/evidencia; notificación/recibo disponible | `[ ]` |
| REC-04 | Rechazar paquete e iniciar devolución | En envío `EN_TRANSITO`, elegir devolución, escribir comentario y desmarcar checks; probar comentario vacío; confirmar; luego generar QR de devolución con ubicación | UI devolución; `POST /api/v1/shipments/{id}/devolucion`, `POST /devolucion-qr`; SQL `shipment_returns`, `shipments.estado` | Comentario obligatorio; estado `DEVOLUCION`; registro de checks no marcados; QR de devolución generado con token/expiración; solo destinatario/admin; estado incorrecto rechazado | `[ ]` |
| REC-05 | Confirmar recepción grupal de parada | Desde QR de parada de ruta, abrir confirmación y enviar checklist/firma/fotos para los paquetes de la parada (`POST /api/v1/shipments/entregar-grupal`); probar paquetes ajenos/algunos ya entregados | UI confirmación grupal; API; SQL `shipments` de cada paquete, `shipping_route_*`, `commission_vas_usages` | Solo paquetes de la parada del receptor; todos los nuevos pasan a `ENTREGADO`; ya entregados no duplican evidencia/chat/comisión; fotos y VAS se contabilizan por envío (TAR-06); QR grupal de un solo uso | `[ ]` |
| REC-06 | Consultar recibo, descargar PDF y calificar | Abrir recibo del envío entregado (`/app/confirmacionexitosa?shipmentId=...`), revisar datos, descargar PDF, revisar liquidación de comisiones; calificar transportista/remitente según corresponda | UI recibo; `GET /api/v1/shipments/{id}/receipt`, `GET .../receipt.pdf`; `POST .../rating`; SQL `shipment_ratings`, `commission_settlements`, `shipment_attachments` | Recibo solo para participantes/admin; cada perfil recibe únicamente `commission_settlements` cobrados a su propio usuario (el destinatario solo ve sus comisiones, nunca las del remitente/transportista); PDF válido con detalle de pago, evidencias y sus comisiones; calificación válida una vez por actor/envío y actualiza promedio; no se puede calificar envío no entregado ni a sí mismo | `[ ]` |
| REC-07 | Chat, tracking, notificaciones y permisos de documentos | Enviar mensajes al transportista/remitente; abrir tracking; revisar notificaciones; intentar adjuntar documentos (debe estar restringido al remitente) y descargar adjuntos permitidos | UI/chat/tracking; `GET/POST /api/v1/shipments/{id}/messages`; `POST /tracking-query`; `GET .../attachments`; `POST .../attachments` con token de receptor; `GET .../attachments/{id}/file` | Chat y tracking funcionan para participantes; notificaciones se leen; receptor no puede subir documentos (`403`) pero sí descargar los permitidos (remitente/receptor/admin); accesos ajenos denegados; VAS tracking contabilizado (TAR-04) | `[ ]` |
| REC-08 | Verificar datos de pago y ausencia de pasarela | Revisar en dashboard/recibo momento de pago, método y proveedor; confirmar que no se debitó dinero real ni se exige pago en línea | UI dashboard/receptor, recibo; SQL `shipment_contact`; revisar que no existan movimientos de pasarela | Se muestran preferencias acordadas (`contra_entrega`/`pago_recogida`, efectivo/transferencia/proveedor); no hay cobro real con pasarela; las comisiones internas sí quedan en cuentas/recibos | `[ ]` |

---

## 9. Actividades del Administrador

| ID | Actividad | Cómo ejecutar / datos | Cómo chequear | Resultado esperado | Evidencia / resultado |
|---|---|---|---|---|---|
| ADM-01 | Acceso y vistas generales del Panel Admin | Iniciar sesión admin y seleccionar perfil Administrador; recorrer Dashboard, Paquetes, Rutas, Transacciones, Nodos, Métricas, Métricas Estándar; abrir detalle/timeline/chat de un envío; probar filtros y búsqueda | UI `/paneladmin`; `GET /api/v1/admin/summary`, `/admin/metrics`, `/admin/metrics/standard`, `/admin/events`, `/admin/nodes`; `GET /api/v1/shipments/visible?exclude_test=true`; SQL conteos | Acceso solo admin; resumen y métricas coherentes con BD; paquetes muestran datos y timeline/chat; filtros y exportación funcionan sin errores de consola | `[ ]` |
| ADM-02 | Gestión de usuarios y transportadores bloqueados | Crear usuario, editar datos/rol/cuenta, desactivar/reactivar; intentar desactivarse a sí mismo o dejar sin admin; bloquear/desbloquear transportista; verificar sesiones revocadas y efecto en pujas | UI Usuarios/Transportadores bloqueados; `POST/PATCH/DELETE /api/v1/admin/users...`, `POST .../unblock-bids`; SQL `users`, eventos; login con usuario editado | Creación/edición persiste y respeta validaciones/permisos; no se puede dejar sistema sin admin; usuario desactivado no inicia sesión; transportista bloqueado no puja hasta desbloquear | `[ ]` |
| ADM-03 | Administrar tarifas y topes libres | En Gestión Tarifas seleccionar uso/cuenta; crear/editar/eliminar/inactivar tarifas; editar valor, tipo, descripción, **Tope libre** y asignaciones; cambiar TRM/moneda; guardar y recargar; revisar `Tracking Envío Adicional` y `freeLimit` | UI `/ratemanagement` y modal de tarifa; `GET/PUT /api/v1/admin/rates`; SQL `rate_management_settings.state`; probar efecto en una liquidación de prueba | Valores y `freeLimit` persisten y se muestran tras recargar/otro navegador; asignaciones por usuario se reflejan; solo admin con permisos; configuración inválida rechazada; efecto en cobros verificado en TAR-01/TAR-08 | `[ ]` |
| ADM-04 | Panel Admin → Cobros: maestro y detalle | Abrir **Cobros** en el menú del Panel Admin; buscar por código/ruta/actor/estado; seleccionar envío; revisar información del envío y todos los cobros (flete/VAS), topes, tarifas, actor, cuenta y fechas; exportar CSV | UI `AdminChargesView` (`/paneladmin` → Cobros); `GET /api/v1/admin/commissions/shipments`, `GET /api/v1/admin/commissions/shipments/{id}`; SQL `commission_settlements`, `commission_settlement_items`, `commission_vas_usages` | Maestro muestra solo envíos con cobros, totales y última liquidación; búsqueda/exportación funcionan; detalle coincide exactamente con BD/recibo; actualización refresca lista y detalle; errores de red/permiso se muestran sin romper UI | `[ ]` |
| ADM-05 | Generar cuenta de cobro por email | En detalle de Cobros, pulsar **Generar cuenta de cobro** en un cobro de flete y en uno VAS; confirmar diálogo; revisar correo del actor y PDF adjunto; probar reenvío, actor sin correo y fallo/deshabilitado de SMTP | UI Cobros/notificación; `POST /api/v1/admin/commissions/settlements/{id}/account-statement`; bandeja de correo; PDF; SQL/auditoría `commission_account_statement_email` | Respuesta `sent=true` con `statement_number`, destinatario y monto; correo recibido solo por el actor del cobro con asunto, cuerpo HTML y PDF adjunto que contiene envío, actor, tarifas, total y cuenta; fallo SMTP devuelve error visible (`502`) y auditoría de error; cobro inexistente `404`; botón deshabilitado si no hay correo | `[ ]` |
| ADM-06 | Incidentes y apoyo | Abrir un incidente desde panel/admin/soporte; revisar detalle, evidencias, estado de correo; reenviar correo; registrar/actualizar apoyo de incidente; verificar notificaciones y timeline | UI `Apoyo incidente`/dashboard admin; APIs `/api/v1/shipments/{id}/incidents`, reenvío/soporte; SQL `shipment_incidents`; bandeja de correo | Incidente visible con datos/evidencias; reenvío actualiza estado de email sin duplicar incidente; acciones de soporte registradas y reflejadas en notificaciones/timeline; permisos admin correctos | `[ ]` |
| ADM-07 | Configuración del sistema y auditoría | Revisar Configuración del Panel Admin (email/variables); validar que no se muestren secretos; probar guardado con rol no autorizado; revisar `logs/audit-events.log` tras acciones admin | UI Configuración; `GET/PUT` de system settings/email; archivo de auditoría; SQL `system_settings` | Configuración visible/editable solo por admin; secretos enmascarados o no devueltos; cambios persisten; acciones admin (tarifas, usuarios, cuenta de cobro) dejan registro de auditoría | `[ ]` |
| ADM-08 | Supervisar cuentas de comisión y estados | Consultar `GET /api/v1/commissions/account` con usuario de prueba y `GET /api/v1/admin/commissions/accounts` con admin; cambiar estado de cuenta (`PATCH .../status`) a `suspended`/`closed` y generar un nuevo cobro; luego reactivar | API/Postman; SQL `commission_accounts` (`balance`, `status`); intentar nuevo tracking/adjunto/foto con cuenta suspendida/cerrada | Saldo refleja todas las liquidaciones; cuenta suspendida/cerrada no recibe nuevos cobros; reactivación permite nuevos cobros; cambio solo admin `user:manage` | `[ ]` |
| ADM-09 | Conciliación y reportes | Exportar CSV de Cobros y comparar totales con recibos, cuentas y BD; revisar que no haya duplicados por reintentos; documentar saldos por actor | UI exportación CSV; SQL sumas por `shipment_id`/`user_id`; `GET /api/v1/commissions/account`; `GET /api/v1/admin/commissions/accounts` | Totales del maestro = suma de liquidaciones = saldo acumulado de cuentas; sin liquidaciones duplicadas; moneda/TRM consistentes; diferencias documentadas como hallazgo | `[ ]` |

---

## 10. Actividades del Sistema / integraciones (transversal)

| ID | Actividad | Cómo ejecutar / datos | Cómo chequear | Resultado esperado | Evidencia / resultado |
|---|---|---|---|---|---|
| SIS-01 | Persistencia y trazabilidad del envío | Recorrer flujo completo y revisar `shipments`, `shipment_contact`, `shipment_status_history`, `shipment_attachments`, `shipment_returns` | SQL y `GET /timeline`; UI timeline | Cada transición tiene registro con actor/fecha/operación; no se pierden datos ni se duplican; estados y fechas coherentes | `[ ]` |
| SIS-02 | Idempotencia y concurrencia | Repetir con misma `Idempotency-Key`: aceptar puja, recoger, entregar, devolución, recibo/cobro; hacer doble clic rápido en botones de acción | API con mismo header; UI doble clic; SQL conteos de historial/liquidaciones/evidencias | Reintentos no duplican transiciones, mensajes, evidencias, cobros ni correos; conflictos devuelven `409` con detalle claro | `[ ]` |
| SIS-03 | Seguridad, autorización y privacidad | Probar con cada rol accesos a envíos/rutas/chat/documentos/recibos ajenos; intentar manipular IDs, roles o montos en payload; verificar headers de seguridad y CORS | UI/API con tokens de roles distintos; revisar respuestas `401/403/404`; headers HTTP; no exponer tokens/correos de más | Cada actor solo accede a lo permitido; admin puede operar según permisos; datos sensibles no se filtran en respuestas no autorizadas; validaciones de servidor prevalecen sobre UI | `[ ]` |
| SIS-04 | Notificaciones y correos del flujo | Revisar correos de: verificación de registro, recuperación de contraseña, envío en tránsito al receptor, entrega al remitente con enlace a recibo, alerta de incidente y cuenta de cobro; revisar `/notificaciones` y estados | Bandejas de prueba; SQL `shipment_incidents.email_status`; logs de email; UI notificaciones; enlaces de los correos | Correos con diseño/plantilla correcta, sin placeholders sin resolver, enlaces funcionales, destinatarios correctos; notificaciones derivadas de eventos; sin duplicados por reintentos; fallos de email registrados sin romper flujo | `[ ]` |
| SIS-05 | Jobs y vencimientos | Ejecutar/forzar `POST /api/v1/shipments/validate-overdue-deliveries` o esperar worker de vencimientos; revisar envíos vencidos e incidentes por entrega excedida | API; SQL `shipments`, `shipment_incidents`, `shipment_status_history`; logs de arranque | Envíos vencidos marcados correctamente; incidentes generados sin duplicados; notificaciones/estados coherentes; worker no tumba la API | `[ ]` |
| SIS-06 | Archivos y almacenamiento | Subir/descargar adjuntos y fotos; reiniciar API; abrir recibo PDF y adjuntos tras reinicio; probar archivo inexistente | UI/API; SQL `shipment_attachments.file_path`; sistema de archivos del entorno; descarga PDF | Archivos persisten en almacenamiento y se sirven con permisos correctos; rutas inválidas no exponen archivos ajenos; limpieza/rollback no deja archivos huérfanos | `[ ]` |
| SIS-07 | Integridad de recibos y PDFs | Generar recibo JSON y PDF para envíos con y sin cobros/VAS; comparar con BD y panel Cobros; abrir PDF en lector; probar recibo como destinatario, remitente y transportista | `GET /receipt`, `/receipt.pdf`; `GET /admin/commissions/shipments/{id}`; visor PDF | Recibo contiene datos de envío, pago, evidencias y solo los `commission_settlements` cobrados al usuario que consulta (JSON y PDF filtrados); el destinatario no ve cobros de otros perfiles; PDF abre legible; montos/monedas coinciden; Panel Cobros sí muestra todos | `[ ]` |
| SIS-08 | Regresión de correo/cuenta de cobro | Probar cuenta de cobro con SMTP deshabilitado, destinatario sin correo, cobro inexistente y reenvío; verificar que no cambia saldos ni crea liquidaciones | UI Cobros; API; SQL `commission_accounts`, `commission_settlements`; logs/auditoría | Error controlado y visible; no se alteran saldos/liquidaciones; reenvío solo reenvía el documento; auditoría registra éxito/error; no se envía a un actor distinto | `[ ]` |

---

## 11. Validación de cobros de tarifas (espacio dedicado)

> **Esta sección es obligatoria dentro de la ejecución:** para cada envío de prueba, registrar aquí las tarifas, topes libres, montos liquidados, recibos y envío de cuentas de cobro. Adjuntar capturas/PDF y completar la tabla de Acta al final.

### 11.1 Reglas de negocio que se validan

1. Solo usuarios **Premium** con tarifas asignadas/por defecto generan liquidaciones; Freemium no se cobra.
2. **Comisión de flete:** se liquida al confirmar recogida si `payment_timing=pago_recogida`, o al confirmar entrega si `payment_timing=contra_entrega`, a los participantes Premium del flete (`remitente` y `transportista`, sin duplicar si son el mismo usuario).
3. **VAS por demanda (usuario Premium que realiza la demanda):**
   - **Tracking del envío:** primeras 2 consultas libres (o `freeLimit` configurado); desde la 3.ª se liquida `Tracking Envío Adicional`.
   - **Gestión de documentos adjuntos:** primeros 2 archivos libres (o `freeLimit` configurado); desde el 3.º se liquida la tarifa por archivo.
   - **Evidencia de envío (fotografías de recepción):** primeras 2 fotos libres (o `freeLimit` configurado); desde la 3.ª se liquida la tarifa por foto. La firma no cuenta como fotografía.
4. Los topes libres se configuran por tarifa en el administrador (`freeLimit`) y se guardan con cada uso en `commission_vas_usages.free_limit`.
5. Los valores de tarifas fijas se almacenan en USD y se convierten a la moneda de la cuenta usando la TRM configurada; las porcentuales se calculan sobre la base correspondiente.
6. Cada liquidación actualiza el saldo de `commission_accounts`; una cuenta `suspended`/`closed` no recibe nuevos cobros; los cobros son idempotentes por evento/referencia.
7. Los recibos y el Panel Admin → Cobros deben mostrar el mismo detalle; la cuenta de cobro por email se envía al actor de la liquidación.

### 11.2 Casos de validación de tarifas y cobros

| ID | Caso | Cómo ejecutar / datos | Cómo chequear | Resultado esperado | Evidencia / resultado |
|---|---|---|---|---|---|
| TAR-01 | Configuración de tarifas y topes libres | Admin → Gestión Tarifas: verificar/editar `Envío estándar` (porcentaje 4% del valor del flete), una tarifa porcentual, `Tracking del envío` (`freeLimit=2`), `Tracking Envío Adicional` (`freeLimit=0`), `Gestión de documentos adjuntos` (`freeLimit=2`), `Evidencia de envío` (`freeLimit=2`), TRM; asignar a `REM-PREMIUM`/`TRA-PREMIUM`/`REC-PREMIUM`; guardar y recargar | UI modal “Tope libre (usos sin cobro)”; `GET/PUT /api/v1/admin/rates`; SQL `rate_management_settings.state`; verificar cambio de `freeLimit` a otro valor (ej.: `1`) y restaurar | Tarifas y `freeLimit` persisten por uso/cuenta; recarga y otro navegador muestran los valores; asignaciones y defaults se respetan; `Tracking Envío Adicional` aparece en catálogo; no se puede guardar TRM inválida/negativa | `[ ]` |
| TAR-02 | Comisión de flete `pago_recogida` | `SHIPMENT-A`: `REM-PREMIUM` + `TRA-PREMIUM`, precio aceptado `100000 COP`, `payment_timing=pago_recogida`; asignar tarifas (ej.: remitente fijo 2 USD + 5%, transportista fijo 2 USD), TRM `4000`; confirmar recogida; luego intentar confirmar entrega/repetir | Antes de recoger: `GET /commissions/account` y SQL `commission_settlements` = 0. Después de recoger: cuenta remitente/transportista, `commission_settlements`, `items`, recibo, Panel Cobros; repetir evento | Al recoger: 2 liquidaciones de flete (remitente `8000 + 5000 = 13000 COP`; transportista `8000 COP` si aplica la configuración); `event=pickup`, `charge_kind=freight`, ítems correctos; saldos aumentan; entrega no duplica; Freemium no recibe cobro; cuenta suspendida no recibe | `[ ]` |
| TAR-03 | Comisión de flete `contra_entrega` | `SHIPMENT-B`: mismo esquema pero `payment_timing=contra_entrega`, precio `50000 COP`; confirmar recogida y luego entrega; probar participante Freemium y pago en recogida en un envío separado | Antes de entregar: sin liquidaciones de flete; después de entregar: `commission_settlements` con `event=delivery`, `payment_timing=contra_entrega`; recibo/Panel Cobros; repetir entrega; revisar Freemium | La comisión de flete se liquida únicamente en entrega; montos según base `50000`; participante Freemium omitido; repetir entrega no duplica; si es `pago_recogida` no liquida en entrega | `[ ]` |
| TAR-04 | VAS Tracking del envío / adicional | `SHIPMENT-C` con `REM-PREMIUM` y `Tracking del envío` asignado (`freeLimit=2`), tarifa adicional activa; abrir `/seguimiento?shipmentId=...` o llamar `POST /shipments/{id}/tracking-query` 4 veces; probar `freeLimit` cambiado y adicional inactivo | Respuesta de cada consulta (`query_number`, `free_limit`, `charged`, `tariff_name`, `total_amount`); SQL `commission_vas_usages` (`service=tracking`, secuencia 1..4), `commission_settlements` (`charge_kind=vas`, `vas_service=tracking`), cuenta; recibo/PDF/Admin Cobros | Consultas 1 y 2 sin cobro; 3.ª y 4.ª cobran `Tracking Envío Adicional` (ej.: 0.75 USD × TRM = `3000 COP` c/u); `query_number` incrementa; cuenta suma `6000 COP`; recibo muestra `VAS · Tracking`; sin tarifa adicional activa o usuario Freemium no cobra; cambio de `freeLimit` se refleja en nuevas consultas | `[ ]` |
| TAR-05 | VAS Gestión de documentos adjuntos | `SHIPMENT-D` con `REM-PREMIUM` y tarifa de documentos (`freeLimit=2`); subir 4 archivos válidos; probar archivo inválido y exceso de tamaño; probar `freeLimit=1` en segunda ronda | `POST /shipments/{id}/attachments` (cada uno); SQL `shipment_attachments`, `commission_vas_usages` (`service=documents`, secuencia 1..4), `commission_settlements` (`vas_service=documents`), saldo; recibo/PDF; UI límite 50 | Archivos 1–2 libres; archivos 3–4 generan una liquidación por archivo a la tarifa configurada (ej.: 0.75 USD × TRM = `3000 COP` c/u; saldo `6000 COP`); inválidos no crean registro ni cobro; `freeLimit` configurable modifica el umbral; Freemium no cobra; máximo técnico 50 | `[ ]` |
| TAR-06 | VAS Evidencia de envío (fotos) | `SHIPMENT-E` con `REC-PREMIUM` (o transportista en entrega a tercero) y tarifa `Evidencia de envío` (`freeLimit=2`); confirmar recepción/tercero con 1, 2, 3 y 4 fotos; incluir firma; probar toma de fotos en UI y API; probar `freeLimit=1` | UI confirmación de recepción (múltiples fotos), API `POST /entregar`/`entregar-tercero`; SQL `shipment_attachments.kind=foto` vs `firma`, `commission_vas_usages` (`service=evidence`), liquidaciones, cuenta; recibo | Firma no genera uso VAS; fotos 1–2 sin cobro; 3.ª y 4.ª generan una liquidación por foto (ej.: 1.25 USD × TRM = `5000 COP` c/u; saldo `10000 COP`); `freeLimit` configurable funciona; actor no Premium no cobra; secuencia por envío; grupo repite por cada envío | `[ ]` |
| TAR-07 | Moneda, TRM y redondeo | Configurar tarifa fija en USD y tarifa porcentual; variar TRM de prueba; crear envío en COP/USD según soporte; revisar `commission_settlement_items` y recibos | `GET /admin/rates`; SQL `currency`, `trm`, `total_amount`, `tariff_value`, `applied_amount`; PDF/recibo | Conversión consistente (`fijo USD × TRM` a moneda de cuenta; porcentaje sobre base), redondeo a 2 decimales, moneda mostrada correctamente en cuenta/recibo/PDF; sin `NaN`, negativos ni división por cero | `[ ]` |
| TAR-08 | Asignaciones, defaults y tarifas inactivas | Probar usuario Premium con asignaciones explícitas; usuario Premium sin asignaciones (usar `defaultRates`); tarifa de comisión inactiva; VAS base no asignada; usuario Freemium; cuenta sin tarifas | `rate_management_settings.assignments/defaultRates`; `GET /commissions/account`; SQL `commission_settlements`, `commission_vas_usages`; revisar resolver en comportamiento observable | Asignaciones explícitas activas tienen prioridad; si no hay, se usan defaults Premium; fallback de comisión configurado; tarifas inactivas no cobran; VAS sin tarifa base asignada no cobra; Freemium nunca recibe cargos | `[ ]` |
| TAR-09 | Cuenta, saldo, idempotencia y estado | Con un usuario Premium realizar varios envíos/VAS; consultar cuenta; repetir llamadas de cobro con misma referencia; suspender cuenta (`PATCH /admin/commissions/accounts/{user_id}/status`) y generar nuevo uso; reactivar; probar cuenta cerrada | `GET /api/v1/commissions/account`; `GET /api/v1/admin/commissions/accounts`; SQL `commission_accounts` (`balance`, `status`), `commission_settlements`; uso de tracking/adjunto/foto | Saldo = suma exacta de liquidaciones; un mismo documento/foto no se cobra dos veces; cuenta `suspended`/`closed` no recibe nuevos cobros; reactivada vuelve a liquidar; moneda/estado visibles en recibo | `[ ]` |
| TAR-10 | Recibo y detalle de liquidaciones | Abrir recibo de envíos con: comisión de flete, VAS tracking, VAS documentos y VAS evidencia; descargar PDF; comparar con Panel Cobros; probar recibo como destinatario/remente/transportista y acceso de actor ajeno | UI `/app/confirmacionexitosa`; `GET /shipments/{id}/receipt` y `.pdf`; SQL `commission_settlements/items`; Panel Cobros | JSON/PDF/UI incluyen solo los `commission_settlements` cuyo `user_id` coincide con el usuario de la sesión (el destinatario solo ve sus comisiones; nunca remitente/transportista); detalle con `charge_kind`, `vas_service`, evento, momento de pago, tarifa, valor, aplicado, total y estado de cuenta; etiquetas legibles (`VAS · ...`, `Por demanda`); totales coinciden con BD; Panel Cobros (admin) muestra todos; actor ajeno recibe `403` | `[ ]` |
| TAR-11 | Panel Cobros: maestro-detalle y cuenta de cobro | Admin → Cobros; verificar maestro (búsqueda, totales, última liquidación), seleccionar envíos con múltiples cobros; generar cuenta de cobro a cada actor (flete y VAS); revisar correo/PDF; probar reenvío, actor sin correo, SMTP deshabilitado; revisar auditoría | UI `AdminChargesView`; `GET /admin/commissions/shipments`, `GET .../shipments/{id}`, `POST .../settlements/{id}/account-statement`; bandeja; PDF; auditoría `commission_account_statement_email` | Maestro lista todos los envíos con cobros y totales; detalle muestra toda la información del envío y todos los cobros; cada cobro envía cuenta de cobro solo al actor respectivo con PDF adjunto y número `CC-...`; no cambia saldos; errores controlados y auditados | `[ ]` |
| TAR-12 | Regresión de tarifas y recibos | Después de cambiar `freeLimit`, tarifas o TRM, repetir un flujo mínimo (nuevo envío + tracking/adjunto/foto) y verificar que las liquidaciones nuevas usan la configuración vigente y las anteriores conservan su detalle histórico | Comparar antes/después en SQL `commission_settlement_items`, `commission_vas_usages.free_limit`; recibos nuevos vs antiguos; Panel Cobros | Nuevos cobros usan nueva configuración; cobros históricos no se recalculan ni duplican; recibos reflejan la tarifa aplicada al momento; no hay errores de regresión en envíos sin cobros (Freemium) | `[ ]` |

### 11.3 Formato de registro de cobros por envío (llenar durante la prueba)

| Código de envío | Forma de pago | Actor | Concepto / tarifa | Tope libre | Base / cantidad | Valor tarifa | Monto aplicado | Cuenta (saldo/estado) | Recibo PDF | Panel Admin Cobros | Cuenta de cobro email | Resultado | Observaciones |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `<SHIPMENT_ID>` | `contra_entrega` / `pago_recogida` | `<actor>` | `Comisión flete` / `VAS Tracking` / `VAS Docs` / `VAS Evidencia` | `2` / `0` | | | | | `[ ]` | `[ ]` | `[ ]` | `[ ]` | |
| | | | | | | | | | `[ ]` | `[ ]` | `[ ]` | `[ ]` | |
| | | | | | | | | | `[ ]` | `[ ]` | `[ ]` | `[ ]` | |

### 11.4 Acta de validación de cobros de tarifas

| Campo | Registro |
|---|---|
| Fecha de ejecución | |
| Responsable / tester | |
| Entorno y versión desplegada | |
| Envíos probados (`SHIPMENT_ID`) | |
| Configuración de tarifas/TRM usada | |
| Total flete esperado vs. liquidado | |
| Total VAS esperado vs. liquidado | |
| Saldos por actor verificados | |
| Recibos PDF verificados | |
| Cuentas de cobro enviadas (actor / email / número) | |
| Hallazgos / desviaciones | |
| Firma / aprobación | |

---

## 12. Matriz resumida de cobertura

| Proceso | Actividades principales | Responsable de ejecución | Evidencia mínima | Estado |
|---|---|---|---|---|
| Acceso y cuentas | Registro, verificación, login, perfiles, recuperación, perfil/vehículos | QA / cada actor | Correo, captura, API/DB | `[ ]` |
| Remitente | Crear envío, adjuntos, pujas, aceptar, evidencia/QR, validar, ruta, devolución/cierre, tracking/chat/calificación | QA Remitente | Timeline, recibos, DB | `[ ]` |
| Transportista | Perfil/vehículos, buscar/pujar/retirar, recoger QR, rutas/grupal, tercero, devolución, incidente, chat/tracking | QA Transportista | Historial, evidencias, correos | `[ ]` |
| Receptor | Dashboard, QR, recepción checklist/firma/fotos, devolución/QR, recepción grupal, recibo/calificación | QA Receptor | Evidencias, PDF, DB | `[ ]` |
| Administrador | Dashboard, usuarios, tarifas, Cobros, cuentas de cobro, incidentes, configuración, conciliación | QA Admin | Capturas, PDFs, correos, auditoría | `[ ]` |
| Sistema | Persistencia, idempotencia, seguridad, notificaciones, jobs, archivos, integridad de recibos | QA Backend / QA | SQL, logs, API, correos | `[ ]` |
| Tarifas y cobros | TAR-01 a TAR-12 y acta de validación | QA Financiero / Admin | Tabla 11.3, PDFs, saldos | `[ ]` |

---

## 13. Fuera de alcance / supuestos conocidos

- No existe integración con pasarela de pagos real ni payout automático: se validan preferencias de pago, comisiones internas y cuentas de cobro generadas por email/PDF.
- La wallet y los prototipos blockchain/verificación no forman parte del flujo transaccional actual; no se consideran criterio de aceptación de este plan.
- Las pruebas de correo requieren SMTP habilitado en el entorno; si está deshabilitado, marcar los casos de email como `[B]` y validar al menos el error controlado (`502`/estado `disabled`).
- Cualquier cambio de tarifas, TRM o cuentas debe hacerse sobre el entorno de pruebas o con autorización expresa en producción; registrar los valores iniciales para restaurarlos al finalizar.
