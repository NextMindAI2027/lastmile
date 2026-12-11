# STACK.md

# Arquitectura Frontend — React + Vite + FastAPI + SQLite

## 1. Objetivo

Definir los principales criterios técnicos y arquitectónicos para construir una aplicación web moderna utilizando:

* **Frontend:** React + Vite
* **Lenguaje:** TypeScript
* **Backend:** FastAPI + Python
* **Base de datos:** SQLite
* **Arquitectura frontend:** Vertical Slides
* **Comunicación:** HTTP/REST + JSON
* **Autenticación:** Token-based authentication
* **Autorización:** RBAC — Role-Based Access Control
* **Validación:** Frontend y Backend
* **Estado remoto:** TanStack Query
* **Estado local/global:** Zustand cuando sea necesario

La aplicación debe ser:

* Segura
* Escalable
* Mantenible
* Modular
* Consistente
* Testeable
* Accesible
* Preparada para evolucionar hacia una base de datos de mayor capacidad

---

# 2. Stack tecnológico

## Frontend

| Tecnología            | Responsabilidad              |
| --------------------- | ---------------------------- |
| React                 | UI                           |
| Vite                  | Build/dev server             |
| TypeScript            | Tipado estático              |
| React Router          | Routing                      |
| TanStack Query        | Estado servidor              |
| Zustand               | Estado global/local complejo |
| Axios o Fetch         | HTTP                         |
| React Hook Form       | Formularios                  |
| Zod                   | Validación                   |
| Vitest                | Unit testing                 |
| React Testing Library | Component testing            |
| Playwright            | E2E                          |
| ESLint                | Calidad de código            |
| Prettier              | Formato                      |
| Husky + lint-staged   | Quality gates                |

---

# 3. Arquitectura: Vertical Slides

La aplicación debe organizarse mediante una arquitectura basada en **Vertical Slides**.

El concepto consiste en dividir la aplicación por funcionalidades verticales completas en lugar de organizarla exclusivamente por tipo técnico.

Ejemplo tradicional:

```text
components/
services/
hooks/
pages/
utils/
```

La arquitectura propuesta:

```text
features/
    authentication/
    users/
    profiles/
    dashboard/
    reports/
    notifications/
```

Cada funcionalidad contiene sus propios elementos:

```text
users/
├── components/
├── pages/
├── hooks/
├── services/
├── schemas/
├── types/
├── store/
└── index.ts
```

Esto permite que cada funcionalidad sea una unidad relativamente independiente.

---

# 4. Estructura general

```text
src/
│
├── app/
│   ├── App.tsx
│   ├── router.tsx
│   ├── providers.tsx
│   └── routes.tsx
│
├── features/
│   │
│   ├── authentication/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── schemas/
│   │   ├── types/
│   │   └── index.ts
│   │
│   ├── users/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── schemas/
│   │   ├── types/
│   │   └── index.ts
│   │
│   ├── profiles/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── schemas/
│   │   └── types/
│   │
│   └── dashboard/
│
├── shared/
│   ├── components/
│   ├── hooks/
│   ├── layouts/
│   ├── ui/
│   ├── utils/
│   ├── constants/
│   ├── types/
│   └── validation/
│
├── infrastructure/
│   ├── http/
│   │   ├── client.ts
│   │   ├── interceptors.ts
│   │   └── errors.ts
│   │
│   ├── storage/
│   └── configuration/
│
├── assets/
│
├── main.tsx
└── vite-env.d.ts
```

---

# 5. Principio de Vertical Slice

Cada funcionalidad debe poder evolucionar de manera independiente.

Ejemplo:

```text
features/users/
```

contiene todo lo necesario para trabajar con usuarios.

```text
users/
├── components/
│   ├── UserForm.tsx
│   ├── UserTable.tsx
│   └── UserCard.tsx
│
├── pages/
│   ├── UsersPage.tsx
│   ├── UserCreatePage.tsx
│   └── UserEditPage.tsx
│
├── services/
│   └── users.api.ts
│
├── hooks/
│   └── useUsers.ts
│
├── schemas/
│   └── user.schema.ts
│
└── types/
    └── user.types.ts
```

Esto evita crear dependencias innecesarias entre funcionalidades.

---

# 6. Routing

Utilizar React Router.

Ejemplo conceptual:

```text
/login

/dashboard

/users
/users/new
/users/:id
/users/:id/edit

/profiles
/profiles/:id

/reports
/settings
```

Las rutas deben dividirse en:

```text
Public Routes
Private Routes
Role Protected Routes
```

Ejemplo:

```text
/login
    ↓
Public

/dashboard
/users
/reports
    ↓
Authenticated

/users
/profiles
    ↓
Permission protected
```

---

# 7. Route Guards

No se debe confiar exclusivamente en el frontend para proteger una ruta.

El frontend debe:

1. Verificar si existe una sesión válida.
2. Verificar los permisos disponibles.
3. Ocultar o bloquear funcionalidades no autorizadas.
4. Redirigir al usuario cuando corresponda.

Pero el backend **siempre debe realizar nuevamente la autorización**.

Ejemplo:

```text
React
  │
  ├── ¿Está autenticado?
  │       │
  │       ├── NO → /login
  │       │
  │       └── SI
  │
  ├── ¿Tiene permiso?
  │       │
  │       ├── NO → /403
  │       │
  │       └── SI
  │
  └── Renderizar recurso
```

---

# 8. Autenticación

La autenticación debe implementarse contra FastAPI.

Flujo recomendado:

```text
React
  │
  │ POST /auth/login
  ▼
FastAPI
  │
  ├── Validar usuario
  ├── Validar password
  ├── Generar sesión/token
  │
  ▼
React
```

La aplicación debe evitar almacenar contraseñas.

El backend debe almacenar únicamente hashes seguros.

Nunca:

```text
password = "123456"
```

Debe utilizarse un algoritmo de hashing apropiado en el backend.

---

# 9. Manejo de tokens

Una estrategia recomendada:

```text
Access Token
+
Refresh Token
```

El Access Token debe tener una vida relativamente corta.

Ejemplo:

```text
Access Token
15 - 30 minutos

Refresh Token
Horas / días
```

El mecanismo exacto debe definirse en FastAPI.

Para aplicaciones web, se recomienda considerar cookies:

```text
HttpOnly
Secure
SameSite
```

especialmente para evitar exponer tokens sensibles directamente al JavaScript del navegador.

---

# 10. Autorización basada en perfiles

La autorización debe utilizar RBAC:

```text
User
  ↓
Profile / Role
  ↓
Permissions
```

Ejemplo:

```text
Usuario
   │
   ▼
Administrador
   │
   ├── users.read
   ├── users.create
   ├── users.update
   ├── users.delete
   ├── reports.read
   └── profiles.manage
```

Otro usuario:

```text
Usuario
   │
   ▼
Operador
   │
   ├── users.read
   └── reports.read
```

---

# 11. Permisos

Los permisos deben representar acciones y no únicamente pantallas.

Ejemplo correcto:

```text
users.read
users.create
users.update
users.delete

profiles.read
profiles.create
profiles.update
profiles.delete

reports.read
reports.export
```

Evitar:

```text
canSeeUsersPage
canSeeReportsPage
```

Los permisos deben ser reutilizables.

---

# 12. Frontend Authorization

El frontend puede utilizar una función:

```typescript
hasPermission("users.create")
```

Ejemplo conceptual:

```tsx
{hasPermission("users.create") && (
    <CreateUserButton />
)}
```

Esto mejora la experiencia del usuario.

Sin embargo:

> Ocultar un botón NO constituye una medida de seguridad.

FastAPI debe verificar nuevamente:

```text
POST /users
        ↓
Authentication
        ↓
Authorization
        ↓
Permission: users.create
        ↓
Operation
```

---

# 13. Modelo de autorización

La aplicación debe trabajar conceptualmente con:

```text
User
 └── Profile
      └── Permissions
```

Opcionalmente:

```text
User
 └── Profiles[]
      └── Permissions[]
```

si posteriormente se requiere que un usuario tenga múltiples perfiles.

---

# 14. Consistencia entre Frontend y Backend

Los permisos deben tener una definición única.

Ejemplo:

```typescript
export const Permissions = {
    USERS_READ: "users.read",
    USERS_CREATE: "users.create",
    USERS_UPDATE: "users.update",
    USERS_DELETE: "users.delete"
} as const;
```

El backend debe utilizar exactamente los mismos identificadores conceptuales.

No debe ocurrir:

```text
Frontend:
users.create

Backend:
USER_CREATE
```

sin una capa de mapeo claramente definida.

---

# 15. Comunicación con FastAPI

Toda comunicación debe realizarse mediante una capa HTTP centralizada.

No hacer:

```tsx
fetch("http://localhost:8000/users")
```

directamente desde los componentes.

Preferir:

```text
Component
   ↓
Hook
   ↓
Service
   ↓
HTTP Client
   ↓
FastAPI
```

Ejemplo:

```text
UserPage
   ↓
useUsers()
   ↓
users.api.ts
   ↓
httpClient
   ↓
FastAPI
```

---

# 16. API Client

Crear un cliente HTTP central:

```text
infrastructure/http/client.ts
```

Debe centralizar:

* Base URL
* Headers
* Authentication
* Timeout
* Error handling
* Serialization
* Response handling

Ejemplo:

```typescript
const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL,
    timeout: 15000
});
```

---

# 17. Variables de entorno

Nunca colocar URLs de API directamente en el código.

Utilizar:

```text
.env
.env.development
.env.production
```

Ejemplo:

```env
VITE_API_URL=http://localhost:8000/api
```

Importante:

> Las variables `VITE_*` son visibles en el bundle frontend.

Por lo tanto:

**Nunca colocar secretos en variables VITE.**

Nunca:

```env
VITE_DATABASE_PASSWORD=
VITE_SECRET_KEY=
VITE_PRIVATE_API_KEY=
```

---

# 18. Manejo de errores

Todos los errores provenientes de FastAPI deben transformarse en un modelo consistente.

Ejemplo:

```json
{
  "code": "USER_NOT_FOUND",
  "message": "Usuario no encontrado",
  "details": null
}
```

El frontend debe distinguir:

```text
400 → Bad Request
401 → Unauthorized
403 → Forbidden
404 → Not Found
409 → Conflict
422 → Validation Error
429 → Too Many Requests
500 → Internal Server Error
```

---

# 19. Estados de UI

Toda operación asíncrona debe contemplar:

```text
idle
loading
success
error
empty
```

Ejemplo:

```tsx
if (isLoading) {
    return <Loading />;
}

if (isError) {
    return <ErrorState />;
}

if (!data?.length) {
    return <EmptyState />;
}

return <UserList data={data} />;
```

Nunca asumir que la API siempre responde correctamente.

---

# 20. TanStack Query

Para información proveniente de FastAPI se recomienda utilizar TanStack Query.

Ejemplos:

```text
useQuery
useMutation
useInfiniteQuery
```

Esto permite administrar:

* Cache
* Refetch
* Loading
* Error
* Invalidación
* Optimistic Updates
* Retry

Ejemplo conceptual:

```text
useUsers()
     ↓
TanStack Query
     ↓
users.api.ts
     ↓
FastAPI
```

---

# 21. Estado global

No todo debe almacenarse en un store global.

Utilizar:

### React State

Para:

```text
Modal
Form
Toggle
Tab
Input
```

### TanStack Query

Para:

```text
Users
Orders
Reports
API data
```

### Zustand

Para:

```text
UI global
Current user
Preferences
Navigation state
Application configuration
```

Evitar convertir Zustand en una copia de la base de datos.

---

# 22. Formularios

Utilizar:

```text
React Hook Form
+
Zod
```

Ejemplo:

```text
UserForm
   ↓
React Hook Form
   ↓
Zod Schema
   ↓
API
```

La validación frontend mejora UX.

La validación backend sigue siendo obligatoria.

---

# 23. Seguridad

Principales amenazas a considerar:

```text
XSS
CSRF
Session Hijacking
Broken Access Control
Injection
Credential Stuffing
Brute Force
Sensitive Data Exposure
```

Medidas:

* HTTPS
* Cookies seguras
* HttpOnly
* SameSite
* CSP
* CORS correctamente configurado
* Validación backend
* Rate limiting
* Password hashing
* Expiración de tokens
* Principio de mínimo privilegio

---

# 24. CORS

FastAPI debe permitir únicamente los orígenes necesarios.

Evitar en producción:

```text
allow_origins=["*"]
```

Preferir:

```text
https://app.midominio.com
```

Durante desarrollo:

```text
http://localhost:5173
```

---

# 25. XSS

Evitar:

```tsx
dangerouslySetInnerHTML
```

salvo que exista una razón explícita y el HTML haya sido sanitizado.

React escapa automáticamente la mayoría del contenido renderizado.

No introducir HTML proveniente directamente del usuario.

---

# 26. CSRF

Si se utilizan cookies para autenticación, debe analizarse cuidadosamente la protección CSRF.

Considerar:

```text
SameSite
CSRF Token
Origin validation
```

La estrategia depende del modelo de autenticación seleccionado en FastAPI.

---

# 27. SQLite

SQLite es apropiado para:

* Desarrollo
* Prototipos
* Aplicaciones pequeñas
* Aplicaciones con carga moderada
* Aplicaciones embebidas

No debe asumirse que SQLite será suficiente para cualquier nivel de concurrencia.

La arquitectura debe permitir migrar posteriormente a:

```text
PostgreSQL
```

sin modificar significativamente el frontend.

---

# 28. Independencia del Frontend respecto a la BD

React nunca debe conocer:

```text
SQLite
SQL
tables
indexes
```

React únicamente conoce:

```text
API contracts
DTOs
resources
commands
queries
```

Arquitectura:

```text
React
   │
   │ REST/JSON
   ▼
FastAPI
   │
   ▼
Application
   │
   ▼
Domain
   │
   ▼
Repository
   │
   ▼
SQLite
```

---

# 29. API Contract

Debe existir un contrato explícito entre React y FastAPI.

Ejemplo:

```text
GET /api/users
GET /api/users/{id}

POST /api/users
PUT /api/users/{id}
DELETE /api/users/{id}
```

Las respuestas deben ser consistentes.

Ejemplo:

```json
{
    "data": {},
    "meta": {}
}
```

Para colecciones:

```json
{
    "data": [],
    "meta": {
        "page": 1,
        "pageSize": 20,
        "total": 120
    }
}
```

---

# 30. Versionamiento de API

Preparar el frontend para APIs versionadas.

Ejemplo:

```text
/api/v1/users
```

Posteriormente:

```text
/api/v2/users
```

Esto evita acoplar el frontend a una versión específica permanentemente.

---

# 31. Paginación

Nunca descargar grandes cantidades de registros innecesariamente.

Utilizar:

```text
?page=1&pageSize=20
```

o paginación basada en cursor cuando sea necesario.

La UI debe soportar:

```text
Loading
Pagination
Empty
Error
Retry
```

---

# 32. Performance

Considerar:

* Code splitting
* Lazy loading
* React.lazy
* Suspense
* Memoización cuando sea necesaria
* Virtualización de listas grandes
* Compresión
* Optimización de imágenes
* Cache HTTP
* TanStack Query cache
* Bundle analysis

No utilizar `useMemo` y `useCallback` indiscriminadamente.

La optimización debe responder a problemas reales.

---

# 33. Lazy Loading

Las funcionalidades grandes deben cargarse bajo demanda.

Ejemplo conceptual:

```text
Dashboard
     ↓
Users
     ↓
Reports
     ↓
Administration
```

No cargar todo el sistema inicialmente.

---

# 34. Componentización

Los componentes deben tener una responsabilidad clara.

Evitar componentes gigantes:

```text
UserManagementPage.tsx
```

con miles de líneas.

Separar:

```text
UserList
UserFilters
UserForm
UserActions
UserTable
UserModal
```

---

# 35. Design System

Crear una capa UI común:

```text
shared/ui/
```

Ejemplo:

```text
Button
Input
Select
Modal
Dialog
Table
Badge
Alert
Card
Spinner
Pagination
```

Esto garantiza coherencia visual.

---

# 36. Coherencia de UX

La aplicación debe mantener reglas consistentes para:

### Botones

```text
Primary
Secondary
Danger
Ghost
```

### Estados

```text
Loading
Success
Warning
Error
Disabled
```

### Formularios

Todos deben tener:

```text
Label
Input
Validation
Error
Help text
```

### Confirmaciones

Operaciones destructivas deben solicitar confirmación.

---

# 37. Accesibilidad

La aplicación debe considerar:

```text
WCAG
ARIA
Keyboard navigation
Focus management
Color contrast
Screen readers
```

Ejemplo:

```tsx
<button
    aria-label="Eliminar usuario"
>
```

No depender exclusivamente del color para comunicar estados.

---

# 38. Responsive Design

La aplicación debe diseñarse para:

```text
Mobile
Tablet
Desktop
Large Desktop
```

No diseñar primero únicamente para desktop.

Utilizar un sistema consistente de:

```text
breakpoints
spacing
typography
containers
grid
```

---

# 39. Observabilidad

El frontend debe poder identificar:

```text
Errores
Performance
API failures
Authentication failures
Navigation errors
```

Debe evitar registrar:

```text
Passwords
Access Tokens
Refresh Tokens
Sensitive personal data
```

en logs.

---

# 40. Logging

Nunca:

```typescript
console.log(token);
console.log(password);
console.log(userSensitiveData);
```

Los logs de producción deben ser controlados.

---

# 41. Testing

La aplicación debe utilizar diferentes niveles de pruebas.

## Unit Tests

Para:

```text
utils
hooks
validation
business UI logic
```

## Component Tests

Para:

```text
Forms
Tables
Dialogs
Components
```

## Integration Tests

Para:

```text
Feature + API mocking
```

## E2E

Para flujos críticos:

```text
Login
Logout
Create User
Edit User
Authorization
Permission denied
```

---

# 42. Estructura de tests

Puede utilizarse:

```text
tests/
├── unit/
├── integration/
└── e2e/
```

o mantener los tests junto al código:

```text
UserForm.tsx
UserForm.test.tsx
```

Para componentes, esta última opción suele facilitar el mantenimiento.

---

# 43. Calidad de código

Configurar:

```text
ESLint
Prettier
TypeScript strict
Husky
lint-staged
```

El código debe pasar antes del commit:

```text
Type Check
Lint
Format
Tests
```

---

# 44. TypeScript

Activar modo estricto.

```json
{
  "compilerOptions": {
    "strict": true
  }
}
```

Evitar:

```typescript
any
```

cuando exista una alternativa tipada.

Preferir:

```typescript
unknown
```

cuando realmente se desconoce el tipo.

---

# 45. DTOs

Los modelos utilizados por la API no deben confundirse necesariamente con los modelos internos de UI.

Ejemplo:

```text
UserResponseDTO
UserFormModel
UserViewModel
```

Esto permite que cambios de la API no obliguen a modificar toda la interfaz.

---

# 46. Feature Boundary

Una feature no debe acceder directamente a los detalles internos de otra feature.

Evitar:

```text
users/
   ↓
reports/components/internal
```

Preferir interfaces públicas:

```text
features/users/index.ts
```

Ejemplo:

```typescript
export {
    UserCard,
    useCurrentUser
};
```

---

# 47. Dependencias

Regla:

```text
features
    ↓
shared
    ↓
infrastructure
```

Evitar dependencias circulares:

```text
users → reports → users
```

Las dependencias deben fluir en una dirección clara.

---

# 48. Configuración

Centralizar configuración:

```text
infrastructure/configuration/
```

Ejemplo:

```typescript
export const config = {
    apiUrl: import.meta.env.VITE_API_URL,
    environment: import.meta.env.MODE
};
```

---

# 49. Seguridad de autorización

Nunca implementar únicamente:

```tsx
if (user.role === "admin")
```

Preferir permisos:

```tsx
hasPermission("users.delete")
```

Esto permite que el backend evolucione de:

```text
Role
```

hacia:

```text
Role
 ↓
Permissions
```

sin modificar toda la aplicación.

---

# 50. Principio de mínimo privilegio

Cada usuario debe recibir únicamente los permisos necesarios.

Ejemplo:

```text
Administrador
    users.*
    profiles.*
    reports.*

Operador
    users.read
    reports.read

Consulta
    reports.read
```

No entregar permisos administrativos por defecto.

---

# 51. Sesión

La aplicación debe contemplar:

```text
Login
Logout
Session expiration
Token refresh
Unauthorized response
Forbidden response
```

Cuando FastAPI responda:

```text
401
```

el frontend debe ejecutar una estrategia centralizada de sesión.

No implementar lógica diferente de logout en cada componente.

---

# 52. 401 vs 403

Debe existir una diferencia clara.

```text
401 Unauthorized
```

Significa:

```text
No existe una autenticación válida.
```

Acción habitual:

```text
→ Login
```

Mientras:

```text
403 Forbidden
```

significa:

```text
El usuario está autenticado,
pero no tiene permisos.
```

Acción habitual:

```text
→ /403
```

---

# 53. Estados de autorización

El frontend debe considerar:

```text
Unknown
Authenticated
Unauthenticated
Unauthorized
```

Evitar renderizar momentáneamente una pantalla protegida antes de conocer el estado de autenticación.

---

# 54. Loading global

Puede existir un indicador global para:

```text
Initial authentication
Critical navigation
Global mutations
```

Pero no debe utilizarse un spinner global para cada petición pequeña.

---

# 55. UX para errores

No mostrar:

```text
Internal Server Error
```

como única respuesta al usuario.

Mostrar mensajes comprensibles:

```text
No fue posible cargar los usuarios.

Verifica tu conexión e inténtalo nuevamente.
```

Los detalles técnicos deben permanecer en logs.

---

# 56. Arquitectura final

La arquitectura general debe seguir:

```text
                         ┌──────────────────────┐
                         │       Browser        │
                         │                      │
                         │ React + Vite         │
                         │ TypeScript           │
                         └──────────┬───────────┘
                                    │
                                    │ HTTPS / REST
                                    ▼
                         ┌──────────────────────┐
                         │       FastAPI        │
                         │                      │
                         │ Authentication       │
                         │ Authorization        │
                         │ Validation           │
                         │ Business Logic       │
                         └──────────┬───────────┘
                                    │
                                    ▼
                         ┌──────────────────────┐
                         │      Repository      │
                         └──────────┬───────────┘
                                    │
                                    ▼
                         ┌──────────────────────┐
                         │       SQLite         │
                         └──────────────────────┘
```

---

# 57. Flujo de autenticación

```text
┌──────────┐
│  React   │
└────┬─────┘
     │
     │ POST /auth/login
     ▼
┌──────────┐
│ FastAPI  │
└────┬─────┘
     │
     ├── Validate credentials
     │
     ├── Validate user status
     │
     ├── Load profile
     │
     ├── Load permissions
     │
     └── Create session/token
              │
              ▼
        ┌──────────────┐
        │ Authenticated│
        │    Session   │
        └──────┬───────┘
               │
               ▼
        React Application
```

---

# 58. Flujo de autorización

```text
Request
   │
   ▼
Authentication
   │
   ├── FAIL → 401
   │
   ▼
Load User
   │
   ▼
Load Profile
   │
   ▼
Load Permissions
   │
   ▼
Check Permission
   │
   ├── FAIL → 403
   │
   ▼
Execute operation
```

---

# 59. Flujo de una Vertical Slice

Ejemplo: crear usuario.

```text
UsersPage
    │
    ▼
UserForm
    │
    ▼
useCreateUser()
    │
    ▼
users.api.ts
    │
    ▼
HTTP Client
    │
    ▼
POST /api/v1/users
    │
    ▼
FastAPI
    │
    ▼
Authorization
    │
    ▼
Business Logic
    │
    ▼
SQLite
```

La feature completa permanece cohesionada.

---

# 60. Principios arquitectónicos

La aplicación debe respetar:

### SOLID

Especialmente:

```text
SRP
OCP
DIP
```

### DRY

No duplicar lógica.

### KISS

Evitar complejidad innecesaria.

### YAGNI

No implementar funcionalidades que todavía no se necesitan.

### Separation of Concerns

Separar:

```text
UI
State
API
Authentication
Authorization
Infrastructure
```

---

# 61. Escalabilidad

La solución debe poder evolucionar:

```text
SQLite
   ↓
PostgreSQL
```

y:

```text
FastAPI
   ↓
Multiple API instances
```

sin que React necesite conocer los detalles internos.

El frontend debe depender del contrato HTTP y no de la infraestructura.

---

# 62. Evolución futura

La arquitectura debe permitir incorporar:

```text
PostgreSQL
Redis
Celery / Background Workers
Message Broker
WebSockets
Notifications
File Storage
Object Storage
Observability
CI/CD
Docker
Kubernetes
```

sin reconstruir completamente el frontend.

---

# 63. Preparación para Docker

La aplicación debe poder ejecutarse posteriormente como:

```text
frontend
backend
database
```

Ejemplo:

```text
docker-compose
│
├── frontend
├── backend
└── database
```

Para producción, SQLite debe evaluarse nuevamente según volumen, concurrencia y disponibilidad requerida.

---

# 64. CI/CD

El pipeline debe ejecutar como mínimo:

```text
Install
   ↓
Type Check
   ↓
Lint
   ↓
Unit Tests
   ↓
Build
   ↓
E2E Tests
   ↓
Deploy
```

Un build que no pase los quality gates no debe desplegarse.

---

# 65. Definition of Done

Una funcionalidad no se considera terminada hasta cumplir:

```text
[ ] TypeScript sin errores
[ ] ESLint sin errores
[ ] Tests creados
[ ] Validación implementada
[ ] Loading implementado
[ ] Empty state implementado
[ ] Error state implementado
[ ] Autorización implementada
[ ] Responsive
[ ] Accesibilidad básica
[ ] API contract definido
[ ] Manejo de errores
[ ] Seguridad revisada
[ ] Documentación actualizada
```

---

# 66. Regla fundamental

La arquitectura debe mantener esta separación:

```text
                 FRONTEND
                    │
                    │
             HTTP / REST / JSON
                    │
                    ▼
                 BACKEND
                    │
              Authentication
                    │
              Authorization
                    │
               Application
                    │
                 Domain
                    │
              Persistence
                    │
                    ▼
                  SQLite
```

El frontend **no es responsable de la seguridad real**.

El frontend proporciona:

```text
UX
Navigation
Presentation
Client validation
Permission-aware UI
```

FastAPI proporciona:

```text
Authentication
Authorization
Business Rules
Data Validation
Security
Persistence
```

La regla principal es:

> **Nunca confiar en una decisión de seguridad tomada exclusivamente por React.**

---

# 67. Stack recomendado final

```text
Frontend
├── React
├── Vite
├── TypeScript
├── React Router
├── TanStack Query
├── Zustand
├── React Hook Form
├── Zod
├── Vitest
├── React Testing Library
├── Playwright
├── ESLint
└── Prettier

Backend
├── Python
├── FastAPI
├── Pydantic
├── SQLAlchemy / SQLModel
├── SQLite
└── Authentication / RBAC

Architecture
├── Vertical Slides
├── Feature-based architecture
├── Separation of Concerns
├── RBAC
├── API-first
└── Security by design
```

---

# 68. Regla de diseño de la aplicación

Cada nueva funcionalidad debe responder las siguientes preguntas antes de implementarse:

```text
1. ¿A qué Vertical Slice pertenece?

2. ¿Qué ruta tendrá?

3. ¿Qué permisos requiere?

4. ¿Qué endpoints de FastAPI necesita?

5. ¿Qué DTOs utiliza?

6. ¿Qué estado pertenece al servidor?

7. ¿Qué estado pertenece al cliente?

8. ¿Qué validaciones necesita?

9. ¿Qué ocurre durante loading?

10. ¿Qué ocurre si no existen datos?

11. ¿Qué ocurre ante un error?

12. ¿Qué ocurre si el usuario no tiene permisos?

13. ¿Cómo se prueba?

14. ¿Es accesible?

15. ¿Es responsive?

16. ¿Puede evolucionar sin acoplarse a SQLite?
```

Esta lista debe utilizarse como **checklist arquitectónico para cada Vertical Slice**.
