# Inventario de features y legacy

**Fecha:** 2026-12-08  
**Alcance:** `src/features`, rutas, pruebas, CI y material histórico.

## Features (53)

| Grupo | Features |
|---|---|
| Cuenta y acceso | `login`, `registro`, `cambioclave`, `cierresesion`, `guestregistration` |
| Shell y navegación | `mainnavigation`, `layout-principal` (sin consumidores) |
| Envíos | `creacionsolicitudentrega`, `cargosingletrip`, `multiplecargo`, `uploadfiles`, `adjuntos`, `entregatercero`, `trackingshipment`, `timeline`, `gridenvios` |
| Direcciones y ubicación | `address`, `location` |
| Pujas y rutas | `puja`, `pujarflete`, `shippingroute`, `ratemanagement` |
| Dashboards y operación | `dashboardremitente`, `dashboardreceptor`, `dashboardtransportista`, `paneladmin`, `metricas`, `monitor`, `monitor-copia`, `apoyoincidente`, `incident` |
| Comunicación | `chat`, `notificaciones`, `ratings` |
| QR | `qrinvitation`, `qrasignacion`, `qrescaneo`, `qrgenerado`, `qrrecogida`, `compartirqr`, `getinfoqr` |
| Cámara y evidencias | `getpicture`, `tomarfotografias`, `vrificacionblockchain`, `wallet` |
| Confirmaciones | `confirmacionexitosa`, `confirmacionexitosaacciones`, `confirmacionrecepcion`, `confirmaciontransaccion` |
| Demos y referencia | `presentacion`, `diagramasecuencia`, `navegacion-dual-demo`, `naturecargo` (sin consumidores) |

## Rutas

- **Públicas:** `/login`, `/registro`, `/guestregistration`, `/seguimiento`, `/compartirqr`, `/getinfoqr`, `/qrasignacion`, `/diagramasecuencia`, `/presentacion`, `/navegacion-dual-demo`, `/vrificacionblockchain`, `/confirmaciontransaccion`, `/cierresesion`.
- **Privadas con `ProtectedRoute`:** `/app/*`, dashboards, adjuntos, chat, notificaciones, wallet, monitor, métricas, panel admin, rate management, QR de operación, timeline, pujas, fotografías y creación de solicitudes.
- **Roles:** `/paneladmin`, `/metricas`, `/metricas-estandar`, `/monitor`, `/monitor-copia` y `/ratemanagement` exigen administrador; `/app/crear` y `/creacionsolicitudentrega` exigen remitente, con bypass de administrador.
- **Code splitting:** las páginas de features se cargan con `React.lazy`; solo login, registro, cierre de sesión, shell y home permanecen en el bundle inicial.
- **Cliente API:** `src/services/auth/` está dividido en `index`, `shared`, `shipments`, `admin` y `shippingRoutes`, manteniendo el barrel de imports.

## Material legacy

- `src/legacy/` contiene únicamente su `README.md`.
- Quedan más de 30 prototipos HTML fuera de `src/legacy`: raíz, `HTML_OLD/`, `CODIGO/`, `ModeloDB/` y `dist/`.
- `scripts/legacy-report.mjs` solo inspecciona `src/legacy`; por eso reporta 0 aunque existan prototipos históricos fuera.
- `naturecargo/` y `layout-principal/` no tienen consumidores externos.
- `assets/documents` y `assets/usersPictures` son datos de negocio; están respaldados fuera del workspace, pero siguen en el árbol para que la aplicación funcione.

## Pruebas y CI

- Backend: 178 pruebas en 29 archivos; la integración PostgreSQL se ejecuta con `RUN_POSTGRES_INTEGRATION=1`, la integración Redis con `REDIS_URL` y ambas quedan omitidas por defecto.
- E2E: 29 pruebas Playwright en 13 archivos (login, registro, cambio de contraseña/revocación, rutas protegidas, dashboards, creación/carga por asistente, envío con adjunto, puja aceptada con mensaje automático en el chat, entrega con mensaje automático en el chat y enlace al recibo, recogida por QR, devolución completa, ruta multi-destino, recibos con adjuntos/evidencias/calificaciones/cierre para remitente, transportista y receptor, ausencia de `Ver QR` en tránsito para los tres dashboards, persistencia de filtros y panel admin).
- Dependencias: `npm audit` sin vulnerabilidades; React Router 7.18.7 y Vite 6.4.6.
- CI: `.github/workflows/ci.yml` ejecuta typecheck/build, tests backend, `alembic check` y lint crítico con Ruff.
- Lint local: `ruff check app tests migrations scripts --select E9,F63,F7,F82` pasa.
- Operación: `RATE_LIMIT_REDIS_URL` habilita rate limiting compartido; `STORAGE_ROOT`/`DOCUMENTS_DIR`/`USER_PHOTOS_DIR` permiten volumen externo; `X-Request-ID` y logs estructurados están activos.
- Expiración: al iniciar la API y cada `expiry_check_interval_seconds` (300 s) los envíos con fecha deseada vencida pasan a `VENCIDO` (incluidos los `PENDIENTE_RECOGIDA` con transportista asignado) y se ocultan de las listas de usuario.

## Pendiente

- Importar CSS por feature lazy si se busca reducir la carga inicial; hoy `template.css` importa los 36 bloques globalmente.
- Completar E2E de creación/carga paso a paso desde la UI y otros estados avanzados de QR.
- Implementar la vista histórica de devoluciones para remitente y administrador; hoy la devolución se persiste y notifica, pero solo se consulta por estado del envío.
- Mover PII a almacenamiento definitivo y rotar credenciales externas.
- Antivirus, URLs firmadas y backend S3 para archivos; métricas/tracing/alertas centralizadas.
- Actualizar los documentos históricos restantes.
