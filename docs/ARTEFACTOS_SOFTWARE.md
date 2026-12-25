# Artefactos de software — Envío Fácil (LastMile)

| Campo | Valor |
|---|---|
| Solución | Envío Fácil / LastMile |
| Fecha | 25/12/2026 |
| Versión de referencia | 1.18.1 (`version.json`) |
| Alcance | Catálogo por categorías de los artefactos activos, de soporte, de datos y legacy |
| Fuentes | Árbol del repositorio, `package.json`, `backend/README.md`, `docs/INVENTARIO_FEATURES.md` |

> Los conteos corresponden al árbol de trabajo al 25/12/2026 y deben recalcularse cuando cambie el código. No se listan dependencias instaladas ni artefactos generados (`.venv/`, `venv/`, `node_modules/`, `dist/`, `test-results/`, `__pycache__/`, `.ruff_cache/`, `*.tsbuildinfo`). El documento no contiene credenciales ni secretos.

## 1. Resumen de la solución

| Componente | Tecnología | Artefactos principales |
|---|---|---|
| Frontend | React 18, Vite 6, TypeScript, React Router 7 | 455 archivos en `src/`; 61 features; shell de rutas y páginas lazy |
| Backend | FastAPI, SQLAlchemy 2, Alembic, Pydantic Settings, Python ≥ 3.11 | 22 paquetes de dominio, 132 archivos `.py`, 22 routers APIRouter |
| Persistencia | PostgreSQL | 87 revisiones Alembic, seed idempotente y proyección CQRS/event store |
| Archivos | Almacenamiento local configurable | `assets/documents/`, `assets/usersPictures/` (datos de negocio, fuera de Git) |
| Integraciones | SMTP opcional, QR, geolocalización, correo | Plantillas HTML de correo, servicios geo y generación/validación de QR |
| Entrega y calidad | GitHub Actions, Playwright, unittest, Ruff | CI, build Vite, 52 archivos de pruebas backend y 22 specs E2E |

## 2. Criterios de clasificación

- **Activo:** consumido por la aplicación, el build, las pruebas o el despliegue.
- **Soporte:** configuración, CI/CD, scripts, documentación y activos.
- **Datos de negocio:** archivos y catálogos operativos; no se versionan en Git.
- **Legacy / histórico:** prototipos y material anterior a la migración a React; parte de él está excluido por `.gitignore`.

## 3. Catálogo por categorías

### 3.1 Código fuente frontend

| Artefacto | Ruta | Descripción |
|---|---|---|
| Entrada SPA | `index.html`, `src/main.tsx` | Documento base con CSP y montaje de React |
| Shell y rutas | `src/app/` | `App.tsx`, `routes.tsx`, `ProtectedRoute.tsx`, `ErrorBoundary.tsx`, `parameters.ts` |
| Features | `src/features/` | 61 módulos funcionales con páginas, vistas, componentes y estilos propios |
| Shared | `src/shared/` | Componentes y utilidades reutilizables: marca, chat/voz, QR, media/cámara, audio y `FloatingField.tsx` |
| Servicios | `src/services/` | `http.ts`, `session.ts`, `locations.ts`, `page.service.ts`, `qrCode.ts`, `auth/` (10 archivos), `offline/carrierTransitCache.ts` |
| Modelos de dominio | `src/models/` | `domain.model.ts`, `domain.model.md`, `index.ts` |
| Estilos | `src/styles/` | Temas y estilos propios; 36 bloques legacy en `src/styles/legacy/`; `template.css` actúa como manifiesto global |
| Documentación legacy | `src/legacy/README.md` | Único archivo conservado en `src/legacy/` |

**Features (61) por grupo funcional:**

| Grupo | Features |
|---|---|
| Cuenta y acceso | `login`, `registro`, `guestregistration`, `recuperarpassword`, `cambioclave`, `cierresesion` |
| Shell y navegación | `mainnavigation`, `layout-principal` (sin consumidores), `fas`, `process` |
| Envíos y carga | `creacionsolicitudentrega`, `cargosingletrip`, `multiplecargo`, `uploadfiles`, `adjuntos`, `entregatercero`, `trackingshipment`, `timeline`, `gridenvios`, `bidweighting`, `shippingroute` |
| Direcciones y ubicación | `address`, `location` |
| Pujas y tarifas | `puja`, `pujarflete`, `ratemanagement` |
| Dashboards y operación | `dashboardremitente`, `dashboardreceptor`, `dashboardtransportista`, `paneladmin`, `metricas`, `monitor`, `monitor-copia`, `apoyoincidente`, `incident`, `support`, `supportadmin` |
| Comunicación | `chat`, `notificaciones`, `ratings` |
| QR | `qrinvitation`, `qrasignacion`, `qrescaneo`, `qrgenerado`, `qrrecogida`, `compartirqr`, `getinfoqr` |
| Cámara y evidencias | `getpicture`, `tomarfotografias`, `vrificacionblockchain`, `wallet` |
| Confirmaciones | `confirmacionexitosa`, `confirmacionexitosaacciones`, `confirmacionrecepcion`, `confirmaciontransaccion` |
| Demos y referencia | `presentacion`, `diagramasecuencia`, `navegacion-dual-demo`, `naturecargo` (sin consumidores), `hv`, `investor` |

### 3.2 Código fuente backend

| Paquete / artefacto | Ruta | Responsabilidad |
|---|---|---|
| Aplicación ASGI | `backend/app/main.py` | Creación de FastAPI, CORS, middlewares, routers, health check y jobs de `lifespan` |
| Núcleo | `backend/app/core/` | Configuración, auditoría, validación de direcciones, `X-Request-ID`, cabeceras de seguridad, almacenamiento, zona horaria y versión |
| Base de datos | `backend/app/db/` | Sesiones SQLAlchemy (`session.py`) y seed idempotente (`seed.py`) |
| Eventos / CQRS | `backend/app/events/` | `catalog.py`, `commands.py`, `middleware.py`, `models.py`, `projector.py`, `queries.py`, `rebuild.py`, `router.py`, `schemas.py` |
| Autenticación | `backend/app/auth/` | Autorización, bootstrap de admin, verificación de correo, guards, modelos, fotos, router, esquemas y seguridad |
| Envíos y pujas | `backend/app/shipments/` | Direcciones, adjuntos, chat de entrega, duraciones, correos, evidencias, expiración, geocercas, modelos, incidentes por demora, QR, consultas, recibo, router, esquemas y visibilidad |
| Administración | `backend/app/admin/` | Métricas, métricas estándar, usuarios, historial de versiones, router y esquemas |
| Tarifas | `backend/app/rates/` | Modelos, router (admin y cuenta) y esquemas |
| Comisiones y cobros | `backend/app/commissions/` | Servicios administrativos y financieros, reliquidación, estados de cuenta, router y esquemas |
| Rutas de envío | `backend/app/shipping_routes/` | Modelos, recibos, router y esquemas |
| Incidentes y soporte | `backend/app/incidents/`, `backend/app/support/` | Modelos, routers de incidentes/apoyo y soporte/admin, servicios y esquemas |
| Chat y calificaciones | `backend/app/chat/`, `backend/app/ratings/` | Mensajería y calificaciones |
| Notificaciones | `backend/app/notifications/` | Derivación, preferencias, modelos, router y esquemas |
| Ubicaciones y geo | `backend/app/locations/`, `backend/app/geo/` | Catálogos de ubicación y servicio geoEasy |
| Configuración y alarmas | `backend/app/system_settings/`, `backend/app/alarms/` | Ajustes del sistema, menú, alarmas y servicio |
| Otros dominios | `backend/app/profiles/`, `backend/app/referrals/`, `backend/app/vehicles/`, `backend/app/email/` | Perfiles/permisos, referidos, vehículos y servicio de correo |
| Plantillas de correo | `backend/app/email/templates/` | 11 plantillas HTML (estados de cuenta, geocerca, doble opt-in, reset, envíos, incidentes y soporte) |

**Routers HTTP (22 routers en 17 archivos):** prefijos `/auth`, `/admin`, `/admin/rates`, `/account/rates`, `/commissions`, `/admin/commissions`, `/shipments` (envíos e incidentes), `/bids`, `/events`, `/chat`, `/geo`, `/incident-support`, `/locations`, `/notifications`, `/profiles`, `/ratings`, `/shipping-routes`, `/support`, `/admin/support`, `/admin/settings`, `/menu`; los routers de chat, notificaciones, calificaciones y eventos no usan prefijo propio.

### 3.3 Persistencia y datos

| Artefacto | Ruta | Descripción |
|---|---|---|
| Migraciones Alembic | `backend/migrations/versions/` | 87 revisiones; `env.py` y `script.py.mako` configuran autogenerate |
| Espejo SQL histórico | `backend/migrations/sql/` | SQL equivalente de revisiones iniciales; no es vía soportada de migración |
| Esquema de datos documentado | `ModeloDB/modeloDB.md`, `ModeloDB/ModeloDB.html` | Modelo real de PostgreSQL, tablas, relaciones y diagrama ER (material de referencia) |
| Seed | `backend/app/db/seed.py` | Catálogos base, perfiles, permisos y administrador inicial por variables de entorno |
| Reconstrucción de proyección | `backend/app/events/rebuild.py` | Reproyecta envíos desde el event store |
| Scripts SQL legados | `backend/sql/` | `consultar_envio.sql`, `eliminarNotificacionesUsuario.sql`, `eliminarUsuario.sql`, `validar_estado_envio.sql` |
| Datos geográficos | `PuenteNacional.geojson` | Polígono/geoJSON de referencia territorial |
| Datos de negocio | `assets/documents/`, `assets/usersPictures/` | Adjuntos y fotos de usuarios; excluidos de Git y respaldados fuera del workspace |

### 3.4 Pruebas y calidad

| Artefacto | Ruta | Descripción |
|---|---|---|
| Pruebas backend | `backend/tests/` | 52 archivos `test_*.py`; unidad e integración con FastAPI/unittest; PostgreSQL y Redis optativos por variables de entorno |
| Pruebas E2E | `e2e/` | 22 archivos `*.spec.ts` + `fixtures.ts`, `global-setup.ts`, `global-teardown.ts` y `README.md` |
| Configuración Playwright | `playwright.config.ts` | Chromium, ejecución secuencial, trazas ante fallo y setup/teardown globales |
| Plan de pruebas funcional | `pruebas.md` | Plan de pruebas del proceso de envío, subasta, entrega, devolución, cobros, rutas y administración |
| Lint crítico | CI y Ruff | `ruff check app tests migrations scripts --select E9,F63,F7,F82` |
| Typecheck | `npm run typecheck` | Validación TypeScript con `tsc -b` |

### 3.5 Build, CI/CD, versionado y operación

| Artefacto | Ruta | Descripción |
|---|---|---|
| Manifiesto frontend | `package.json`, `package-lock.json` | Dependencias y scripts `dev`, `typecheck`, `build`, `preview`, `test:e2e`, `version:*`, `legacy:*` |
| Configuración Vite | `vite.config.ts` | React, HTTPS de desarrollo, proxy `/api`, versión inyectada y prioridad de rutas SPA frente a prototipos HTML |
| PWA | `public/manifest.webmanifest`, `public/sw.js`, `src/main.tsx` | Manifest de instalación (standalone, iconos y colores de marca), service worker sin caché y registro en el arranque |
| Configuración TypeScript | `tsconfig.json` | Compilación estricta sin emisión |
| Versión | `version.json`, `scripts/version.mjs` | Versión semántica, fecha de compilación y sincronización con `package.json`/`package-lock.json` |
| Reporte legacy | `scripts/legacy-report.mjs` | Inspección de `src/legacy`: reporte, verificación estricta y limpieza de huérfanos |
| CI | `.github/workflows/ci.yml` | Frontend: typecheck/build; backend: migraciones, unittest, `alembic check` y lint sobre PostgreSQL 16 |
| Arranque local | `arranque.bat`, `shotDown.bat` | Inician/detienen backend Uvicorn y frontend Vite en Windows |
| Tareas de editor | `.vscode/tasks.json`, `.vscode/settings.json` | Tareas de desarrollo para FastAPI y Vite |
| Guía de despliegue | `hosting14-Dic-2026.md` | Publicación en VPS Ubuntu: Nginx, PostgreSQL, systemd, TLS, respaldos y variables |
| Certificados de desarrollo | `certs/dev-cert.pem`, `certs/dev-key.pem` | Solo para HTTPS local/cámara; están ignorados por Git |
| Configuración de entorno | `backend/.env.example` | Variables documentadas de API, base de datos, SMTP, rate limiting y almacenamiento |
| Configuración backend | `backend/pyproject.toml`, `backend/requirements.txt`, `backend/requirements-dev.txt`, `backend/alembic.ini` | Dependencias, reglas Ruff y configuración Alembic |
| Scripts operativos | `backend/scripts/disable_legacy_admins.py`, `backend/scripts/e2e_admin.py`, `backend/scripts/e2e_cleanup.py` | Gestión de administradores legados y datos de prueba E2E |

### 3.6 Documentación

| Documento | Ruta | Contenido |
|---|---|---|
| Portada del proyecto | `README.md` | Comandos frontend, rutas principales y referencias de CI/inventario |
| Instrucciones del proyecto | `AGENTS.md` | Reglas de control de versión y flujo de trabajo |
| Inventario funcional | `docs/INVENTARIO_FEATURES.md` | Features, rutas, material legacy, pruebas y CI (conteos de referencia) |
| ADR 0001 | `docs/adr/0001-migracion-legacy.md` | Migración strangler de la UI legacy |
| ADR 0002 | `docs/adr/0002-event-store.md` | Event store y proyección de lectura |
| Arquitectura frontend | `stack.md` | Criterios técnicos y arquitectónicos de la SPA |
| Cobros y liquidación | `pagos.md` | Modelo de pagos, comisiones, cuentas de cobro y tarifas |
| Plan de pruebas | `pruebas.md` | Actividades, criterios de aceptación y evidencia de pruebas |
| Despliegue | `hosting14-Dic-2026.md` | Análisis de la solución y pasos de publicación en VPS |
| Modelo de datos | `ModeloDB/modeloDB.md` | Esquema PostgreSQL y diagrama ER |
| Zonas de ubicación | `hyperlocal.md` | Funcionamiento de zonas de geolocalización por departamento/ciudad, mensajes de Círculo de Confianza, `islocal`, backend, frontend, base de datos, enrutamiento y pruebas |
| Modelo de dominio | `src/models/domain.model.md` | Contratos de dominio consumidos por frontend y backend |
| Datos territoriales | `PuenteNacionalBarrios.md`, `PuenteNacionalSantanderVeredas.md` | Referencias de barrios y veredas |
| README específicos | `backend/README.md`, `e2e/README.md`, `src/legacy/README.md`, `src/styles/legacy/README.md` | Operación, pruebas E2E y notas de legado |

### 3.7 Activos, marca y plantillas

| Artefacto | Ruta | Descripción |
|---|---|---|
| Marca pública | `public/NextMindLogo_SVG.svg`, `public/logo-lastmile.svg`, `public/logo-logistica-pin-rojo.svg`, `public/logo-envio-facil-email.png` | Logos e imágenes de marca |
| Iconos PWA | `public/icons/` | `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` y `apple-touch-icon.png`, generados desde `public/logo-logistica-pin-rojo.svg` |
| Tipografía | `public/fonts/inter/` | 2 fuentes WOFF2 Inter (latina y latina extendida) |
| Medios | `public/introEnvioFacil.mp4`, `public/video.mp4`, `public/lienzo-cut-a.wav` | Video, video de introducción y audio de interfaz |
| Activos de raíz | `NextMindLogo_SVG.svg`, `lienzo-cut-a.wav` | Copias de trabajo de marca y audio |
| Plantillas de correo | `backend/app/email/templates/` | 11 plantillas HTML de notificaciones y soporte |

### 3.8 Legacy y prototipos

| Artefacto | Ruta | Estado |
|---|---|---|
| Prototipos HTML de raíz | `bidweighting.html`, `cargo.html`, `Direccion_OLD.html`, `Dobleoptin.html`, `EntregaTercero.html`, `guestRegistration.html`, `hv.html`, `Incidente.html`, `PlantillaCorreoTransiciónEnvío.html`, `PropuestaInversionista.html`, `ProyecciónTarifas.html`, `Recorrido.html`, `uploadFiles.html`, `vehiculo.html` | 14 prototipos; excluidos de Git por `/*.html` (solo `index.html` está versionado) |
| Prototipos históricos | `HTML_OLD/` | `Direccion.html`, `EntregaTercero.html`, `Incidente.html`, `Qwen_templates.rar` y `Templates_PEND/` (19 archivos); excluido de Git |
| Código histórico | `CODIGO/` | `PrubasHMTL.html` y `rELACION_CLIENTE_ENVIO.txt`; excluido de Git |
| Modelo visual | `ModeloDB/ModeloDB.html` | Vista HTML histórica del modelo; excluido de Git junto con `ModeloDB/` |
| Manifiesto CSS legacy | `template.css` | Importa los 36 bloques globales de `src/styles/legacy/` |
| JavaScript histórico | `template.js` | Material histórico no importado por la aplicación |
| Estilos legacy | `src/styles/legacy/` | 36 archivos CSS + `README.md`; se cargan globalmente vía `template.css` |
| Documentación de legado | `src/legacy/README.md` | Nota de migración; sin código activo en `src/legacy/` |

## 4. Artefactos no presentes o pendientes

Según `backend/README.md` e `docs/INVENTARIO_FEATURES.md`, la solución **no** integra actualmente:

- Pasarela de pagos real ni nodo blockchain; `BLOCKCHAIN_ON` solo afecta el recibo y los adaptadores deben ser consumidores asíncronos de eventos.
- Almacenamiento externo tipo S3, URLs firmadas ni antivirus para archivos.
- Métricas, tracing o alertas centralizadas.
- Vista histórica de devoluciones para remitente y administrador.
- Carga inicial optimizada por feature de CSS legacy (hoy se importa globalmente).

## 5. Mantenimiento

- Actualizar este catálogo cuando se agregue o elimine un módulo backend, una feature frontend, un documento, un script de build/despliegue o un conjunto relevante de migraciones/pruebas.
- Fuentes de verdad para recalcular conteos: `src/features/`, `backend/app/`, `backend/migrations/versions/`, `backend/tests/`, `e2e/`, `docs/` y `git ls-files`.
- Validaciones recomendadas antes de cerrar cambios en la solución: `npm run typecheck`, `npm run build`, `python -m unittest discover -s tests` (desde `backend/`), `python -m alembic check` y `npm run test:e2e` con backend y Vite activos.
- Un cambio documental como este se clasifica como **PATCH** en el control de versión del proyecto.
