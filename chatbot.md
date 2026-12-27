# Chatbot contextual Envío Fácil

Documentación de implementación y operación del chatbot contextual agregado en la versión `1.21.0` (build `2026.12.27`).

## 1. Alcance implementado

- Chatbot flotante disponible en las vistas autenticadas con contexto activo.
- Respuestas basadas únicamente en preguntas y respuestas (Q&A) guardadas para el contexto actual, con un máximo de contextos alternativos de respaldo.
- Contextos dinámicos según la ruta, el rol, el tipo de envío, el paso de creación, la publicación, el estado del proceso y la transición.
- Administración en el panel admin dentro de `Configuración -> Ayuda -> Proceso de Envío`.
- Botones `AI` por estado, transición, paso de creación, publicación y dashboard para abrir el editor de preguntas y respuestas de ese contexto.
- El editor Q&A y los botones `AI` son solo para administradores. Los usuarios finales ven únicamente el chatbot flotante.
- No se integró un proveedor LLM ni credenciales externas: el backend usa coincidencia determinista sobre las Q&A configuradas.

## 2. Arquitectura

| Capa | Implementación |
|---|---|
| Base de datos | Tabla `chatbot_qa_entries` con pregunta normalizada para detectar duplicados |
| Backend | FastAPI, SQLAlchemy 2, Pydantic, Alembic; paquete `backend/app/chatbot/` |
| API pública autenticada | `POST /api/v1/chatbot/ask` |
| API administrativa | `GET/POST /api/v1/admin/chatbot/qa`, `PUT/DELETE /api/v1/admin/chatbot/qa/{qa_id}` |
| Frontend | Cliente HTTP en `src/services/auth/chatbot.ts`, motor de contextos y componentes en `src/features/chatbot/` |
| Integración global | `RootChatbotLayout` en `src/app/routes.tsx` envuelve el árbol de rutas y monta una sola instancia de `<Chatbot />` |
| Administración | Vista `AdminChatbotView` integrada en `PanelAdminPage`, `PanelAdminSidebar` y `VIEW_META` |

## 3. Pasos de implementación

### 3.1 Modelo y migración

1. Se creó el módulo Python `backend/app/chatbot/` con:
   - `models.py`
   - `schemas.py`
   - `service.py`
   - `router.py`
   - `__init__.py`
2. Se definió el modelo `ChatbotQaEntry` en la tabla `chatbot_qa_entries`:
   - `id` UUID como llave primaria.
   - `context_key` de hasta 160 caracteres.
   - `context_label` de hasta 255 caracteres.
   - `question` de hasta 500 caracteres.
   - `answer` de tipo texto.
   - `question_normalized` de hasta 500 caracteres.
   - `created_at` y `updated_at` con zona horaria.
   - Restricción única `(context_key, question_normalized)`.
   - Índice `(context_key, updated_at)`.
3. Se agregó la migración `backend/migrations/versions/20261225_0052_chatbot_qa.py`:
   - `revision = "20261225_0052"`
   - `down_revision = "20261225_0051"`
   - Crea la tabla, la restricción única y el índice, con `downgrade()` reversible.
4. Se ejecutó `alembic upgrade head` y se verificó que la cabeza fuera `20261225_0052`.

### 3.2 Servicio de coincidencia y CRUD

1. En `backend/app/chatbot/service.py` se implementó:
   - Normalización de preguntas: minúsculas, eliminación de acentos, limpieza de signos y espacios.
   - Eliminación de palabras vacías en español y stemming ligero mediante sufijos.
   - Puntuación combinada con `SequenceMatcher` y similitud de tokens (cobertura, precisión y Jaccard).
   - Umbral de coincidencia `MATCH_THRESHOLD = 0.52`.
   - Penalización por contexto de respaldo `FALLBACK_PENALTY = 0.08`.
   - Máximo 5 contextos de respaldo y hasta 8 preguntas relacionadas.
   - Si no se supera el umbral, la respuesta es `source: "none"` con preguntas relacionadas.
   - Si hay coincidencia, devuelve `source: "qa"`, la respuesta, la pregunta que coincidió, el contexto de origen y la confianza.
   - CRUD de Q&A con detección de duplicados normalizados por contexto y error de conflicto.
2. Se ejecutaron pruebas unitarias y de integración del módulo con `backend/tests/test_chatbot.py`.

### 3.3 Esquemas y validaciones

1. En `backend/app/chatbot/schemas.py` se definieron:
   - `ChatbotQaCreate`, `ChatbotQaUpdate` y `ChatbotQaOut`.
   - `ChatbotAskRequest`, `ChatbotAskResponse` y `ChatbotRelatedQuestion`.
2. Se validó:
   - `context_key` entre 2 y 160 caracteres y solo con caracteres permitidos.
   - Pregunta entre 2 y 500 caracteres.
   - Respuesta entre 2 y 4000 caracteres.
   - `prompt` entre 1 y 1000 caracteres.
   - Lista de fallbacks con máximo 5 claves y sin duplicados.

### 3.4 Endpoints y permisos

1. Se registraron los routers en `backend/app/main.py` con el prefijo `/api/v1`.
2. Endpoints:
   - `POST /api/v1/chatbot/ask`: requiere usuario autenticado; valida que el rol tenga acceso al contexto principal y filtra los fallbacks no permitidos.
   - `GET /api/v1/admin/chatbot/qa`: lista Q&A, con filtro opcional `context_key`.
   - `POST /api/v1/admin/chatbot/qa`: crea Q&A; responde `201`; duplicado `409`; validación `422`.
   - `PUT /api/v1/admin/chatbot/qa/{qa_id}`: actualiza etiqueta, pregunta y/o respuesta; inexistente `404`.
   - `DELETE /api/v1/admin/chatbot/qa/{qa_id}`: elimina y responde `204`; inexistente `404`.
3. Reglas de acceso:
   - Administrador: cualquier contexto.
   - `dashboard:{rol}`: solo el rol correspondiente (`remitente`, `transportista` o `receptor`).
   - `creation:*`: solo `remitente`.
   - `process:*`: roles participantes (`remitente`, `transportista`, `receptor`).
   - Cualquier otro contexto: `403`.
4. Las operaciones administrativas registran auditoría con `audit_event` (`chatbot_qa_create`, `chatbot_qa_update`, `chatbot_qa_delete`).

### 3.5 Cliente HTTP del frontend

1. Se creó `src/services/auth/chatbot.ts` con los tipos y funciones:
   - `askChatbot`
   - `listChatbotQa`
   - `createChatbotQa`
   - `updateChatbotQa`
   - `deleteChatbotQa`
2. Se exportaron desde `src/services/auth/index.ts`.
3. Todas las llamadas usan la sesión autenticada y la base `/api/v1`.

### 3.6 Motor de contextos

1. Se creó `src/features/chatbot/context.ts` con:
   - Tipos `ChatbotContext` y `ChatbotContextType`.
   - Claves de dashboard, creación, publicación, estado de proceso y transición.
   - Generación de contextos desde `SHIPMENT_TYPES`, `MAIN_STEPS` y `ALTERNATE_STEPS`.
   - Resolución por ruta en `resolveRouteChatbotContext`.
   - Funciones `getCreationStepContext`, `getCreationPublishContext`, `getProcessStateContext`, `getProcessTransitionContext` y `getDashboardContext`.
2. En `src/features/process/Process.tsx` se exportaron aditivamente `SHIPMENT_TYPES`, `MAIN_STEPS`, `ALTERNATE_STEPS` y los tipos asociados para reutilizarlos en el chatbot y en la administración.
3. Se crearon `contextStore.ts`, `useChatbotContext.ts` y `useRegisterChatbotContext` para registrar el contexto dinámico de una página y limpiarlo al desmontarla.
4. Se corrigió el conflicto de tipos de `contextStore.ts` importando `ChatbotContext` desde `context.ts`.
5. Mapa de rutas de creación (corregido y alineado con las páginas reales):

| Ruta | Tipo de creación |
|---|---|
| `/app/crear`, `/creacionsolicitudentrega` | `single_package` |
| `/app/carga-un-viaje` | `cargo_single` |
| `/app/multiplecargo` | `cargo_multiple` |
| `/app/ruta` | `multi_package` |

### 3.7 Componentes del chatbot

1. `Chatbot.tsx`:
   - Botón flotante inferior derecho con el texto `Asistente`.
   - Modal accesible con título, etiqueta de contexto, historial, preguntas relacionadas y área de texto (`textarea`) para la pregunta.
   - Se renderiza solo si hay sesión y contexto activo.
   - Al abrir por primera vez muestra el saludo `Hola. Soy el asistente AI de Envío Fácil`; al cambiar a un contexto distinto reinicia la conversación y la deja vacía.
   - Usa `createPortal` sobre `document.body`, cierre con `Escape` o clic en el fondo.
   - Usa `requestIdRef` para ignorar respuestas asíncronas de una consulta anterior cuando el contexto cambia.
   - Cuando `source` es `none`, muestra las preguntas relacionadas configuradas como botones.
2. `ChatbotAiButton.tsx`: botón `AI` reutilizable con contador opcional de Q&A configuradas.
3. `ChatbotQaModal.tsx`: editor de preguntas y respuestas de un contexto:
   - Lista las Q&A del contexto.
   - Permite crear, editar y eliminar.
   - Gestiona errores de duplicado y validaciones.
   - Usa `onCloseRef` y actualiza el efecto de teclado/overflow con `context.key`.
4. `DashboardChatbotTools.tsx`: grupo de herramientas de administración para cabeceras de dashboard; muestra el botón `AI` solo a administradores.
5. `chatbot.css`: estilos responsive del botón flotante, modal, mensajes, editor y estados de carga/error.

### 3.8 Integración de rutas y páginas

1. Se montó inicialmente el chatbot en `ProtectedRoute`, `MainNavigationPage` y dashboards, pero se revirtió ese enfoque para evitar instancias duplicadas.
2. La integración final es `RootChatbotLayout` en `src/app/routes.tsx`:
   - Renderiza `<Outlet />` y una sola instancia de `<Chatbot />`.
   - Envuelve todas las rutas de la aplicación.
   - `ProtectedRoute.tsx` quedó sin cambios y `MainNavigationPage.tsx` no necesita montar el chatbot.
3. Registro dinámico de contexto:
   - `CreacionSolicitudEntregaPage.tsx`: usa `variant === 'carga' ? 'cargo_single' : 'single_package'`; registra contexto de publicación cuando `confirmationOpen` es verdadero y contexto de paso en caso contrario.
   - `MultipleCargoPage.tsx`: registra `creation:cargo_multiple:step:{step}` cuando `canCreateRoutes` está activo.
   - `ShippingRoutePage.tsx`: registra `creation:multi_package:step:{step}` cuando `canCreateRoutes` está activo.
   - `CargoSingleTripPage.tsx` reutiliza `CreacionSolicitudEntregaPage` con `variant="carga"`.
4. Cabeceras de dashboards:
   - `DashBoardRemitentePage.tsx`: herramientas en `Mis Paquetes Activos`.
   - `DashBoardReceptorPage.tsx`: herramientas en `ENVIOS PENDIENTES POR RECIBIR`.
   - `DashBoardTransportistaPage.tsx`: herramientas en `Mis Pujas` y `Envíos Disponibles`.
5. La resolución por ruta cubre además `/app/pujas`, `/puja`, `/app/pujar-flete`, `/qrgenerado`, `/qrescaneo`, `/confirmacionrecepcion`, `/confirmacionexitosa-acciones`, dashboards legacy y `/app/home` según el rol.

### 3.9 Administración: Ayuda -> Proceso de Envío

1. Se creó `src/features/paneladmin/components/AdminChatbotView.tsx` y `admin-chatbot.css`.
2. Se agregó el valor `'chatbot'` a `PanelAdminView` en `paneladmin.model.ts`.
3. Se registró en `VIEW_META` de `paneladmin.helpers.ts`:
   - Título: `🤖 Ayuda · Proceso de Envío`
   - Subtítulo: `Preguntas y respuestas del chatbot AI por paso, transición y dashboard`
4. Se agregó en `PanelAdminSidebar.tsx` el grupo estático `Ayuda` con el subítem `Proceso de Envío`.
5. Se agregó el icono `chatbot` en `PanelAdminIcon.tsx` y los estilos de jerarquía lateral en `admin-chatbot.css`.
6. Se conectó `AdminChatbotView` en `PanelAdminPage.tsx` y se ocultaron los botones globales de actualizar/exportar cuando la vista activa es `chatbot`.
7. Contenido de la vista:
   - Selector de los 4 tipos de envío con sus 5 pasos y contexto de publicación.
   - Flujo principal de 5 estados con botón `AI` por estado y por transición.
   - Flujos alternos de 7 estados con botón `AI` por estado y por transición.
   - Tarjetas de dashboards para `remitente`, `transportista` y `receptor` con su botón `AI`.
   - Conteo de Q&A configuradas por contexto, recarga manual y edición mediante `ChatbotQaModal`.
8. El mapeo `TYPE_ROUTES` de la vista admin quedó alineado con las rutas reales de creación.

### 3.10 Validación y versión

1. Se ejecutó `npm run typecheck`.
2. Se ejecutó `npm run build`.
3. Se ejecutaron las pruebas del módulo:
   - `./venv/Scripts/python.exe -m unittest tests.test_chatbot -v`
   - Suite completa: `./venv/Scripts/python.exe -m unittest discover -s tests -p "test_*.py"` -> 381 pruebas correctas, 2 omitidas.
4. Se validó la migración con `alembic heads` -> `20261225_0052 (head)`.
5. Se clasificó el cambio como `MINOR` (nueva funcionalidad compatible) y se ejecutó `npm run version:minor`:
   - Versión anterior: `1.20.6`.
   - Versión nueva: `1.21.0`.
   - Build: `2026.12.27_1.21.0`.
6. Se validó con `npm run version:check` -> `Versión válida: 2026.12.27_1.21.0`.
7. `version.json`, `package.json` y `package-lock.json` quedaron sincronizados.

## 4. Contextos disponibles

| Tipo | Clave | Ejemplo |
|---|---|---|
| Dashboard | `dashboard:{rol}` | `dashboard:remitente` |
| Paso de creación | `creation:{tipo}:step:{n}` | `creation:single_package:step:3` |
| Publicación | `creation:{tipo}:publish` | `creation:cargo_multiple:publish` |
| Estado del proceso | `process:state:{CODIGO}` | `process:state:EN_PUJA` |
| Transición | `process:transition:{ORIGEN}>{DESTINO}` | `process:transition:EN_PUJA>PENDIENTE_RECOGIDA` |

Fallbacks automáticos:

- Una transición puede usar como respaldo el estado de origen.
- La publicación usa como respaldo el último paso (paso 5) de su tipo de envío.
- El último paso de creación usa como respaldo el contexto de publicación.

## 5. Uso administrativo

1. Ingresar con un usuario administrador.
2. Abrir `Configuración -> Ayuda -> Proceso de Envío`.
3. Elegir el tipo de envío, estado, transición o dashboard que se desea documentar.
4. Pulsar el botón `AI` del contexto.
5. En el modal, agregar la pregunta y su respuesta con `Guardar`, o editar/eliminar las existentes.
6. El botón muestra el número de Q&A configuradas para ese contexto.
7. El usuario final verá las respuestas al abrir el chatbot desde la pantalla correspondiente.

## 6. Ejemplos de API

### Consultar el chatbot

```http
POST /api/v1/chatbot/ask
Authorization: Bearer <token>
Content-Type: application/json

{
  "context_key": "process:state:EN_PUJA",
  "prompt": "¿Qué puedo hacer cuando el envío está en puja?",
  "fallback_context_keys": []
}
```

Respuesta con coincidencia:

```json
{
  "source": "qa",
  "context_key": "process:state:EN_PUJA",
  "answer": "Texto configurado por el administrador",
  "matched_question": "¿Qué puedo hacer cuando el envío está en puja?",
  "matched_context_key": "process:state:EN_PUJA",
  "confidence": 1.0,
  "related_questions": [
    { "id": "...", "question": "..." }
  ]
}
```

Sin coincidencia:

```json
{
  "source": "none",
  "context_key": "process:state:EN_PUJA",
  "answer": null,
  "matched_question": null,
  "matched_context_key": null,
  "confidence": null,
  "related_questions": [
    { "id": "...", "question": "..." }
  ]
}
```

### Administrar Q&A

```http
GET    /api/v1/admin/chatbot/qa?context_key=process:state:EN_PUJA
POST   /api/v1/admin/chatbot/qa
PUT    /api/v1/admin/chatbot/qa/{qa_id}
DELETE /api/v1/admin/chatbot/qa/{qa_id}
```

Crear:

```json
{
  "context_key": "process:state:EN_PUJA",
  "context_label": "Proceso · EN_PUJA · En puja",
  "question": "¿Qué significa que el envío esté en puja?",
  "answer": "El envío está publicado para que los transportistas presenten ofertas."
}
```

## 7. Límites conocidos

- No hay respuestas generativas ni integración con un LLM; solo Q&A configuradas.
- Si no hay coincidencia suficiente, el chatbot no inventa respuestas: devuelve `source: "none"` y preguntas relacionadas.
- La edición Q&A y los botones `AI` requieren rol administrador.
- El historial de conversación vive en memoria del componente y se reinicia al cambiar de contexto o recargar la página.

## 8. Archivos principales

### Backend

- `backend/app/chatbot/__init__.py`
- `backend/app/chatbot/models.py`
- `backend/app/chatbot/schemas.py`
- `backend/app/chatbot/service.py`
- `backend/app/chatbot/router.py`
- `backend/app/main.py`
- `backend/migrations/versions/20261225_0052_chatbot_qa.py`
- `backend/tests/test_chatbot.py`

### Frontend

- `src/features/chatbot/context.ts`
- `src/features/chatbot/contextStore.ts`
- `src/features/chatbot/useChatbotContext.ts`
- `src/features/chatbot/Chatbot.tsx`
- `src/features/chatbot/ChatbotAiButton.tsx`
- `src/features/chatbot/ChatbotQaModal.tsx`
- `src/features/chatbot/DashboardChatbotTools.tsx`
- `src/features/chatbot/chatbot.css`
- `src/services/auth/chatbot.ts`
- `src/services/auth/index.ts`
- `src/app/routes.tsx`
- `src/features/process/Process.tsx`
- `src/features/creacionsolicitudentrega/pages/CreacionSolicitudEntregaPage.tsx`
- `src/features/multiplecargo/pages/MultipleCargoPage.tsx`
- `src/features/shippingroute/pages/ShippingRoutePage.tsx`
- `src/features/dashboardremitente/pages/DashBoardRemitentePage.tsx`
- `src/features/dashboardreceptor/pages/DashBoardReceptorPage.tsx`
- `src/features/dashboardtransportista/pages/DashBoardTransportistaPage.tsx`
- `src/features/paneladmin/components/AdminChatbotView.tsx`
- `src/features/paneladmin/components/admin-chatbot.css`
- `src/features/paneladmin/components/PanelAdminSidebar.tsx`
- `src/features/paneladmin/components/PanelAdminIcon.tsx`
- `src/features/paneladmin/pages/PanelAdminPage.tsx`
- `src/features/paneladmin/models/paneladmin.model.ts`
- `src/features/paneladmin/utils/paneladmin.helpers.ts`

### Versión

- `package.json`
- `package-lock.json`
- `version.json`
