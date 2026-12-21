# Gestión de pagos en Envío Fácil

**Fecha de revisión:** 20 de diciembre de 2026  
**Alcance:** backend FastAPI, frontend React, migraciones Alembic, pruebas y configuración de ejemplo.

## Resumen ejecutivo

La solución **todavía no procesa pagos reales con una pasarela**. Lo implementado es:

1. Captura y visualización de **preferencias informativas de pago** para envíos y rutas.
2. Registro de **montos económicos** derivados de la subasta (valor declarado, monto de pujas y precio aceptado).
3. Un **módulo administrativo de tarifas** configurable y persistido; ahora el backend **liquida comisiones internas** de usuarios Premium al confirmar recogida o entrega, según el momento de pago.
4. Un **libro de cuentas de comisiones** por usuario con saldo acumulado, estado (`active`, `suspended`, `closed`), liquidaciones idempotentes y detalle de tarifas aplicadas en el recibo.
5. Un catálogo de **tipos de eventos** y permisos que reservan espacio para transacciones, wallet y blockchain, sin flujos de cobro real que los emitan.
6. Prototipos de **wallet** y **verificación blockchain** con datos simulados y sin integración con backend.

Conclusión: el sistema registra preferencias de pago y **liquida comisiones internas de usuarios Premium** (sin mover dinero real); sigue sin pasarela, conciliación bancaria, payout al transportista ni impuestos. El propio `backend/README.md:149` lo confirma: *“Tampoco integra pasarela de pagos ni nodo blockchain”*.

## 1. Lo que sí está implementado

### 1.1 Preferencias de pago en envíos

Cada envío creado guarda en `shipment_contact`:

| Campo | Valores permitidos / comportamiento |
|---|---|
| `payment_timing` | `contra_entrega` (por defecto) o `pago_recogida` |
| `payment_method` | `efectivo` (por defecto) o `transferencia` |
| `payment_provider` | `nequi`, `daviplata` u `otros`; obligatorio si el método es transferencia |
| `payment_observation` | Texto libre de hasta 1.000 caracteres en la orden de creación |

Evidencia:

- Modelo: `backend/app/shipments/models.py:158-174`.
- Validación Pydantic: `backend/app/shipments/schemas.py:351-362`.
- Persistencia al crear envío: `backend/app/shipments/router.py:2200-2209`.
- La observación de pago **no tiene columna propia** en `shipment_contact`; se guarda como `observation` del primer registro de `shipment_status_history` al crear el envío (`backend/app/shipments/router.py:2218-2227`).
- Migraciones: `20261020_0009_shipment_payment_attachments.py` y `20261021_0010_backfill_shipment_payment_defaults.py`.

Formulario frontend:

- Creación de solicitud (`src/features/creacionsolicitudentrega/pages/CreacionSolicitudEntregaPage.tsx`): selector de momento de pago, método, plataforma de transferencia y observación; validación y envío en el payload (`payment_timing`, `payment_method`, `payment_provider`, `payment_observation`).
- La plataforma no verifica el pago: solo guarda la preferencia acordada para compartirla con el transportista.

### 1.2 Preferencias de pago en rutas de envío

Las rutas (`shipping_routes`) guardan la misma terna:

- `payment_timing`, `payment_method`, `payment_provider` en `backend/app/shipping_routes/models.py:50-52`.
- Esquema de creación en `backend/app/shipping_routes/schemas.py:41-43`.
- Se persisten al crear la ruta (`backend/app/shipping_routes/router.py:622-624`).
- Al agregar un destinatario/paquete a una ruta existente se reutilizan los datos de pago de la ruta para los nuevos envíos (`backend/app/shipping_routes/router.py:667-669`) y cada `ShipmentContact` de paquete los recibe (`backend/app/shipping_routes/router.py:333-342`).
- `ShippingRouteOut` **no devuelve** los campos de pago de la ruta (`backend/app/shipping_routes/schemas.py`), el formulario de ruta no tiene observación de pago y el backend de rutas no exige `payment_provider` cuando el método es transferencia (la validación existe en el frontend y en el esquema de envíos, pero no en `ShippingRouteCreateCommand`).
- Formularios relacionados: `src/features/shippingroute/pages/ShippingRoutePage.tsx`, `src/features/multiplecargo/pages/MultipleCargoPage.tsx` y `src/services/auth/shippingRoutes.ts`.

### 1.3 Montos y precios (sin cobro)

El sistema maneja importes como **datos de la subasta**, no como movimientos de dinero:

- `ShipmentContact.declared_value_amount` / `declared_value_currency` (`backend/app/shipments/models.py:164-166`).
- `BidRecord.monto` / `moneda` (`backend/app/shipments/models.py:189-190`); validados con `Numeric(10,2)` y reglas Pydantic (`backend/app/shipments/schemas.py:14-15`).
- Al aceptar una puja se fija `ShipmentRecord.precio_aceptado = bid.monto` y la moneda (`backend/app/shipments/router.py:2395-2396`).
- En rutas, la aceptación de una puja distribuye el monto por viajes/paquetes y fija `precio_aceptado` en cada envío (`backend/app/shipping_routes/router.py:1888-1900`); hay pruebas de reparto en `backend/tests/test_shipping_routes.py`.
- Las comisiones internas de usuarios Premium se calculan sobre `precio_aceptado` al liquidar (ver sección 1.8); no se calculan impuestos, retención ni payout real al transportista.

### 1.4 Módulo de tarifas administrables

Sí existe una configuración de tarifas, pero es **configuración/consulta**, no cobro:

- Endpoints `GET /api/v1/admin/rates` y `PUT /api/v1/admin/rates` (`backend/app/rates/router.py:13-72`).
- Requieren permisos `rate:read` y `rate:manage`, son de administrador y auditan `rate_settings_update` (`backend/app/rates/router.py:34,44,66-73`).
- Persistencia singleton en la tabla `rate_management_settings` (`backend/app/rates/models.py:10-25`, migración `20261211_0001_rate_management_settings.py`).
- Categorías: `comision`, `vas`, `suscripcion`, `publicidad` (`backend/app/rates/schemas.py:8`).
- Tipos de cobro definidos: `fijo`, `porcentaje`, `mensual`, `por_envio` (`backend/app/rates/schemas.py`).
- El estado incluye matriz por uso (`personal`/`empresarial`) y cuenta (`freemium`/`premium`), TRM, proyecciones, tarifas marcadas y asignaciones por usuario (`backend/app/rates/schemas.py:17-88`).
- Frontend: `src/features/ratemanagement/pages/RateManagementPage.tsx` y `src/features/ratemanagement/services/ratemanagement.service.ts` cargan/guardan contra `/admin/rates`, con caché local (`localStorage`) como respaldo/migración.
- Uso funcional actual: `src/features/mainnavigation/views/SettingsView.tsx` muestra “Tarifas Cuenta” a partir de la caché local, y `userHasActiveTrackingAddon` (`src/features/ratemanagement/services/ratemanagement.service.ts:422`) determina si un usuario tiene la tarifa VAS “Tracking del envío”; ese valor se pasa a la pantalla de seguimiento (`src/features/trackingshipment/pages/TrakingShipmentPage.tsx:21,77`).
- Las tarifas de categoría `comision` activas asignadas a un usuario Premium (o las tarifas por defecto de su uso/cuenta, con respaldo en la primera tarifa de comisión activa) se usan para liquidar comisiones internas.

### 1.5 Visualización en recibos y dashboards

- Recibo individual (HTML y PDF): muestra valor declarado, valor aceptado, momento de pago, método y plataforma (`backend/app/shipments/receipt.py:529-539`; etiquetas en `backend/app/shipments/receipt.py:53-62`).
- Pantalla de confirmación exitosa: muestra los mismos campos (`src/features/confirmacionexitosa/pages/ConfirmacionExitosaPage.tsx:555-572`).
- Dashboard del receptor: columna/filtro “Forma pago” con momento, método y proveedor (`src/features/dashboardreceptor/pages/DashBoardReceptorPage.tsx`, `src/features/dashboardreceptor/utils/receptorShipments.ts:100-115`).
- Recibo de ruta: no se encontraron campos de pago en `backend/app/shipping_routes/receipt.py` ni en su schema de salida; el dato queda en los envíos hijo, no en el recibo de la parada.
- La confirmación de recepción (`POST /shipments/{id}/entregar`) exige checklist y firma, pero **no exige ni verifica pago**.

### 1.6 Eventos, “transacciones” y permisos

- El catálogo de eventos define agregados `transaction`, `wallet`, `blockchain_anchor` y eventos `TransactionInitiated`, `TransactionConfirmed`, `TransactionRejected`, `WalletTransactionRecorded`, `BlockchainAnchorRequested/Confirmed/Failed` (`backend/app/events/catalog.py:4-52`).
- Esos tipos están disponibles en el API genérico de eventos (`POST /api/v1/events`, escritura solo administrador o servicio con `X-Service-Token`; ver `backend/app/events/router.py:35-76`), pero **ningún flujo de pago del producto los emite**.
- La proyección de eventos solo procesa eventos con `aggregate_type == "shipment"` (`backend/app/events/projector.py:8-45`); no hay proyección de pagos, saldos ni wallet.
- “Transacciones” en el panel admin es la vista de `event_store`, no un libro financiero: `src/features/paneladmin/components/AdminTransactionsView.tsx:17` muestra “event_store”; los contadores `transactions` y `transactions_period` cuentan todos los `StoredEvent` (`backend/app/admin/router.py:117-180`).
- Permisos existentes en el seed: `wallet:read`, `transaction:confirm` y `transaction:read_all` (`backend/app/db/seed.py:81`, migración `20261005_0002_profiles.py`). Son permisos de catálogo; no habilitan una pasarela real.

### 1.7 Wallet y blockchain: prototipos desconectados

**Wallet**

- Existe UI en `src/features/wallet/` (MetaMask, WalletConnect, Coinbase Wallet), pero **no está montada en `src/app/routes.tsx`** (no hay ruta `/wallet`).
- `src/features/wallet/services/wallet.service.ts` es completamente simulado: usa `MOCK_WALLET_ADDRESS` (`0x742d...`), URI fija de WalletConnect, retardos artificiales y devuelve una firma hardcodeada.
- No hay endpoints, tablas ni modelos backend de wallet, cuenta, saldo, depósito, retiro o transacción.
- En la pantalla de recepción, el botón “Wallet” solo comprueba `window.ethereum` y, tras un temporizador, hace `form.requestSubmit()`; no solicita ni valida una firma real (`src/features/confirmacionrecepcion/pages/ConfirmacionRecepcionPage.tsx:386-399`).

**Blockchain**

- `src/features/vrificacionblockchain/services/vrificacionblockchain.service.ts` devuelve un snapshot estático (3 nodos, bloque `14589`, transacciones de ejemplo) sin llamadas a red.
- Tampoco está montada como ruta en `src/app/routes.tsx`.
- En backend solo existe el campo de configuración `BLOCKCHAIN_ON` (`backend/app/core/config.py:34`); cuando vale `1`, el PDF del recibo imprime un texto que dice que el recibo tiene respaldo blockchain, pero no hay hash, nodo, anclaje ni transacción registrada (`backend/app/shipments/receipt.py:658-663`).
- La clave pública de usuario se genera como credencial provisional “hasta vincular una wallet” (`backend/app/auth/router.py:322`), sin vínculo efectivo.

### 1.8 Servicio de comisiones internas (usuarios Premium)

- Tablas: `commission_accounts` (una cuenta por usuario, moneda, saldo acumulado y estado), `commission_settlements` (una liquidación única por envío y usuario) y `commission_settlement_items` (desglose de tarifas aplicadas). Migración `20261220_0011_commission_accounts.py`; las cuentas existentes se crean por backfill y las nuevas al registrarse/crearse en admin.
- Se liquidan participantes Premium del flete (`remitente` y `transportista`, sin duplicar si son el mismo usuario); los usuarios Freemium no generan cargos. Las tarifas se resuelven con las asignaciones explícitas de categoría `comision`, luego `defaultRates` del uso/cuenta Premium y finalmente la primera tarifa de comisión activa.
- Momento de liquidación: `pago_recogida` al confirmar la recogida y `contra_entrega` al confirmar la entrega. Cubre flujos individuales, grupales, entrega a tercero y acciones de paquetes de rutas; es idempotente por envío y usuario.
- Cálculo: tarifas `porcentaje` sobre el valor del flete; tarifas `fijo`/`por_envio` configuradas en USD convertidas con la TRM del módulo de tarifas y expresadas en la moneda de la cuenta (`COP` por defecto). Solo se liquidan cuentas con estado `active`.
- API: `GET /api/v1/commissions/account` (cuenta y liquidaciones propias), `GET /api/v1/admin/commissions/accounts` (admin con `user:read_all`) y `PATCH /api/v1/admin/commissions/accounts/{user_id}/status` (admin con `user:manage`, valores `active`, `suspended`, `closed`).
- Recibo individual (JSON/HTML y PDF) y pantalla de confirmación incluyen `commission_settlements` con usuario, rol, evento, base del flete, tarifa aplicada, monto y estado de la cuenta.
- Panel Admin → **Cobros** (`AdminChargesView`): maestro de envíos con cobros liquidados (búsqueda, totales y última liquidación) y detalle por envío con información completa y todos los cobros realizados. Cada cobro permite generar y enviar por email la cuenta de cobro al actor (`POST /api/v1/admin/commissions/settlements/{id}/account-statement`) con PDF adjunto (`backend/app/commissions/statement.py` y plantilla `account_statement.html`).
- Sigue siendo un **registro interno de comisiones**: no cobra al usuario, no mueve dinero real, no genera payout al transportista ni factura electrónica/impuestos. Pruebas en `backend/tests/test_commissions.py`.

### 1.9 Tarifas VAS liquidadas por demanda

- Cada tarifa del administrador guarda `freeLimit` (tope libre configurable, por defecto 2 en tarifas VAS) y las tarifas VAS de servicios puntuales se cobran por uso al usuario Premium que realiza la demanda.
- **Tracking del envío:** `POST /api/v1/shipments/{id}/tracking-query` registra cada consulta; las dos primeras no cobran y desde la tercera se liquida la tarifa `Tracking Envío Adicional`.
- **Gestión de documentos adjuntos:** el límite técnico de adjuntos subió a 50; los dos primeros archivos no cobran y desde el tercero se liquida una comisión por archivo con la tarifa VAS asignada.
- **Evidencia de envío (fotografías):** se pueden adjuntar hasta 5 fotos por confirmación; las dos primeras no cobran y desde la tercera se liquida la tarifa VAS por cada fotografía adicional.
- Los topes libres se persisten en `rate_management_settings` (migración `20261220_0012_vas_demand_billing.py`) y se editan desde el administrador de tarifas. Cada uso queda en `commission_vas_usages` con secuencia, tope aplicado y liquidación asociada; los cobros usan el mismo libro `commission_accounts`/`commission_settlements` y se muestran en el recibo.
- Pruebas: `backend/tests/test_commissions.py` (VAS tracking, documentos, fotos, tope configurable, endpoints y recibo) y `backend/tests/test_rate_management.py`.

### 1.10 Términos y condiciones

- La sección “Pagos y Tarifas” de los términos (`src/features/registro/components/TermsDocument.tsx:494-516`) dice que las tarifas se acuerdan por pujas, que la plataforma podrá cobrar comisión/servicios/impuestos y que los pagos se procesan por los medios habilitados. Es texto legal; no hay implementación que ejecute esos cobros.

## 2. Brechas y riesgos

| Capacidad | Estado |
|---|---|
| Guardar preferencia de pago en envío/ruta | Implementado |
| Calcular valor de puja aceptada | Implementado como dato de subasta |
| Administrar catálogo de tarifas | Implementado (configuración) |
| Aplicar tarifas de comisión a un envío y calcular comisión interna | Implementado para usuarios Premium (sin pasarela ni impuestos) |
| Crear orden/intención de pago | No implementado |
| Pasarela de pago (tarjeta/PSE/Nequi/Daviplata) | No implementado |
| Webhooks y conciliación de pagos | No implementado |
| Estados de pago (`pendiente`, `pagado`, `fallido`, `reembolsado`) | No implementado |
| Libro mayor / movimientos / saldos | Parcial: cuentas y liquidaciones de comisiones internas; sin wallet ni payout |
| Confirmación de transferencia o evidencia de pago | No implementado |
| Liquidación/payout al transportista y retenciones | No implementado |
| Reembolsos, contracargos y disputas financieras | No implementado |
| Facturación electrónica / impuestos | No implementado |
| Wallet cripto y firma real | Solo prototipo UI desconectado |
| Anclaje blockchain | Solo texto en recibo y catálogo de eventos |
| Exposición de pago de ruta en la respuesta/recibo de ruta | Ausente |
| Observación de pago en ruta | Ausente |
| Reportes financieros en panel admin | Ausente; “Transacciones” = eventos |

Riesgos adicionales:

- `payment_observation` solo se conserva como observación del primer cambio de estado; no es consultable como campo de pago ni actualizable.
- La configuración de tarifas en `SettingsView` lee la caché local; otro navegador/usuario podría ver datos desactualizados hasta cargar `/admin/rates`.
- No existe prueba automática de cobro con pasarela, webhook, conciliación ni payout real. Las pruebas cubren persistencia/validación de tarifas, cálculo y liquidación idempotente de comisiones internas (`backend/tests/test_commissions.py`), reparto de precios de pujas y recibos.
- El tutorial/README del backend ya marca la ausencia de pasarela; cualquier texto que prometa cobro automático debe considerarse aspiracional hasta implementar los adaptadores.

## 3. Mapa de archivos relevantes

- `backend/app/shipments/models.py` — `ShipmentRecord.precio_aceptado`, `ShipmentContact` con campos de pago.
- `backend/app/shipments/schemas.py` — validación de pago y payload de creación.
- `backend/app/shipments/router.py` — creación de envío, aceptación de puja y persistencia de pago.
- `backend/app/shipping_routes/models.py`, `schemas.py`, `router.py` — pago de ruta y herencia a paquetes.
- `backend/app/shipments/receipt.py` — pago en recibo HTML/PDF y texto blockchain.
- `backend/app/rates/` — persistencia y API de tarifas.
- `backend/app/commissions/` — modelos, servicio de resolución/liquidación y API de cuentas de comisiones.
- `backend/app/events/catalog.py`, `router.py`, `projector.py` — eventos de transacción/wallet/anclaje; proyección limitada a envíos.
- `backend/app/admin/router.py` — “transacciones” como eventos de `event_store`.
- `backend/migrations/versions/20261020_0009_shipment_payment_attachments.py`, `20261021_0010_backfill_shipment_payment_defaults.py`, `20261126_0033_shipping_routes.py`, `20261211_0001_rate_management_settings.py`.
- `src/features/creacionsolicitudentrega/pages/CreacionSolicitudEntregaPage.tsx` — formulario de preferencias de pago.
- `src/features/shippingroute/pages/ShippingRoutePage.tsx` y `src/features/multiplecargo/pages/MultipleCargoPage.tsx` — pago en rutas.
- `src/features/ratemanagement/` — panel de tarifas, asignaciones y TRM.
- `src/features/wallet/` — prototipo de wallet con mocks.
- `src/features/vrificacionblockchain/` — prototipo de verificación blockchain con datos estáticos.
- `src/features/registro/components/TermsDocument.tsx` — condiciones legales de pagos.

## 4. Recomendación de implementación

1. **Modelo financiero mínimo:** crear tablas de `payment_intent`/`payment`, `payment_event`/webhook log, `refund`, `fee` y `ledger_entry`, con moneda, importe bruto, comisión, impuesto, importe neto, estado, referencia del proveedor e idempotencia.
2. **Pasarela:** abstraer proveedor (por ejemplo Wompi, Mercado Pago, ePayco o PSE) con creación de intención, redirección/checkout, webhook firmado y conciliación. No confiar en la confirmación del navegador.
3. **Flujo de efectivo/transferencia:** si se mantiene pago manual, agregar evidencia de transferencia, confirmación del receptor/transportista y estado de pago; no reutilizar una observación del timeline como sustituto de un registro financiero.
4. **Aplicación de tarifas:** calcular comisión/VAS/suscripción al evento de entrega y registrar el desglose; el dinero debe quedar en un ledger antes de habilitar payout al transportista.
5. **Liquidación y controles:** payout, retenciones, reembolsos, conciliación diaria, reportes financieros en admin, auditoría y pruebas de idempotencia/seguridad.
6. **Wallet/blockchain:** mantener los prototipos fuera de las rutas de producción hasta tener firma verificable, nonce, wallet vinculada y un adaptador de anclaje; el recibo no debe afirmar respaldo blockchain mientras `BLOCKCHAIN_ON` solo agregue texto.
7. **Pruebas:** agregar pruebas de proveedor simulado, webhook duplicado/fuera de orden, fallo de cobro, reintento, reembolso, cálculo de comisiones y conciliación de caja.


Implementado y desplegado:
- Tracking: POST /api/v1/shipments/{id}/tracking-query registra cada consulta; las 2 primeras son libres y desde la 3.ª se liquida Tracking Envío Adicional en la cuenta del usuario Premium que consulta.
- Documentos: el límite técnico subió de 2 a 50 archivos; los 2 primeros no cobran y desde el 3.º se liquida Gestión de documentos adjuntos por archivo.
- Evidencia de envío: la confirmación de recepción permite hasta 5 fotos; las 2 primeras son libres y desde la 3.ª se liquida Evidencia de envío por foto.
- Administrador de tarifas: cada tarifa guarda freeLimit configurable desde el formulario (“Tope libre (usos sin cobro)”); por defecto 2 para Tracking, Documentos y Evidencia, y 0 para las demás. Se agregó y migró la tarifa Tracking Envío Adicional.
- Liquidación: los cobros VAS quedan en commission_accounts, commission_settlements y commission_vas_usages, con idempotencia por envío/servicio/documento/foto y detalle en recibos HTML/PDF.
- Producción: migración 20261220_0012 aplicada, health OK, tarifas VAS verificadas (Tracking del envío: 2, Gestión de documentos adjuntos: 2, Evidencia de envío: 2, Tracking Envío Adicional: 0). Backup previo en /var/backups/lastmile/pre-vas-20261220-110524.sql.gz.
- Validación: 257 pruebas backend OK (2 omitidas), npm run typecheck y npm run build OK.
- Git: cambios sin commit, según lo indicado. pagos.md actualizado.


Implementado y desplegado en el Panel Admin:
- Nuevo acceso “Cobros” en el menú lateral del Panel Admin (AdminChargesView), con maestro de envíos que tienen cobros liquidados: código, estado, ruta, actores, número de cobros, total y última liquidación; incluye búsqueda, actualización y exportación CSV.
- Detalle maestro-detalle: al seleccionar un envío muestra su información completa (ruta, descripción, actores, flete, pago, fechas) y la tabla con todos los cobros realizados: actor, rol, correo, concepto (flete/VAS), tarifas aplicadas, monto, estado de cuenta y fecha.
- Cuenta de cobro por email: cada cobro tiene el botón “Generar cuenta de cobro”, que genera un PDF con el detalle y lo envía al correo del actor respectivo mediante POST /api/v1/admin/commissions/settlements/{id}/account-statement. Incluye número de cuenta de cobro, plantilla HTML y auditoría del envío.
- Endpoints admin: GET /api/v1/admin/commissions/shipments, GET /api/v1/admin/commissions/shipments/{shipment_id} y POST .../settlements/{settlement_id}/account-statement.
- Validación: 261 pruebas backend OK (2 omitidas), npm run typecheck, npm run build y prueba UI en producción con datos simulados OK.
- Producción: desplegado y verificado; backup previo en /var/backups/lastmile/pre-admin-charges-20261220-112148.sql.gz. Actualmente producción no tiene cobros liquidados, por lo que el maestro muestra su estado vacío. Cambios sin commit.