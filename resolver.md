# Cómo resolver los bloqueantes de producción

**Archivo:** `resolver.md`  
**Fecha:** 2026-12-02  
**Referencia:** [`diagnostico4.md`](./diagnostico4.md)  
**Objetivo:** llevar la solución de “compila y pasa pruebas” a “desplegable en producción” resolviendo configuración, credenciales, PII, almacenamiento, proxy/readiness y despliegue reproducible.

> Ejecutar primero en **staging** con una copia de la base y de los archivos. No aplicar cambios destructivos directamente en producción.

## Orden recomendado

| Orden | Bloque | Por qué primero |
|---:|---|---|
| 1 | Configuración (`ENV`, `AUTH_SECRET`, docs, HSTS) | Un error aquí invalida todo lo demás |
| 2 | Credenciales y administradores | Evita accesos heredados y bloqueos operativos |
| 3 | PII y almacenamiento | Requiere ventana, backup y migración de datos |
| 4 | Proxy y readiness | Necesario para rate limiting y orquestación |
| 5 | Despliegue reproducible | Empaqueta y automatiza todo lo anterior |
| 6 | Validación final y go-live | Confirma que los P0 están cerrados |

---

## 1. Configuración: `ENV`, `AUTH_SECRET`, docs y HSTS

### Problema actual

- `ENV` tiene default `development`.
- El `AUTH_SECRET` por defecto solo se rechaza si `ENV` es `staging` o `production`.
- `/docs`, `/redoc` y `/openapi.json` se desactivan solo si `ENV=production`.
- HSTS solo se envía si `ENV=production`.
- Un despliegue que olvide `ENV=production` arranca con el secreto de desarrollo y documentación expuesta.

### Pasos

1. Generar un secreto real (no reutilizar el de desarrollo):

```powershell
python -c "import secrets; print(secrets.token_urlsafe(64))"
```

2. Guardarlo en el gestor de secretos de producción (Vault, AWS Secrets Manager, Docker secret, etc.), nunca en el repositorio.

3. Definir explícitamente en el entorno de producción:

```dotenv
ENV=production
AUTH_SECRET=<secreto-de-64-o-mas-caracteres>
DATABASE_URL=postgresql+psycopg://<usuario>:<clave>@<host>:5432/<db>
CORS_ORIGINS=https://app.example.com
STORAGE_ROOT=/srv/lastmile-data
DOCUMENTS_DIR=assets/documents
USER_PHOTOS_DIR=assets/usersPictures
RATE_LIMIT_REDIS_URL=redis://redis:6379/0
```

4. **Endurecer el arranque** para que no dependa de que el operador recuerde `ENV`. Opción recomendada: añadir un chequeo previo al entrypoint:

```python
# backend/scripts/check_production_config.py (propuesta)
import os
from app.core.config import DEFAULT_AUTH_SECRET, settings

if settings.env != "production":
    raise SystemExit("ENV debe ser production")
if settings.auth_secret == DEFAULT_AUTH_SECRET or len(settings.auth_secret) < 48:
    raise SystemExit("AUTH_SECRET inseguro")
if not settings.database_url.startswith("postgresql"):
    raise SystemExit("DATABASE_URL debe ser PostgreSQL")
print("Configuración de producción válida")
```

Ejecutarlo antes de uvicorn:

```powershell
python scripts/check_production_config.py
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Alternativa más estricta: cambiar `Settings.env` a `Literal[...] | None = None` y fallar si es `None`, obligando a declarar el entorno siempre. Requiere actualizar las pruebas para definir `ENV`.

5. Verificar en staging:

```powershell
$env:ENV="production"
$env:AUTH_SECRET="<secreto>"
python -c "from app.main import create_app; app=create_app(); assert app.openapi_url is None; print('docs off')"
```

```bash
curl -I https://staging.example.com/docs
# Esperado: 404
curl -I https://staging.example.com/openapi.json
# Esperado: 404
curl -I https://staging.example.com/health
# Esperado: Strict-Transport-Security, X-Content-Type-Options, X-Frame-Options
```

### Criterios de aceptación

- El arranque falla si `ENV` no es `production` en el entrypoint de producción.
- Falla si `AUTH_SECRET` falta, es el default o es demasiado corto.
- `/docs`, `/redoc` y `/openapi.json` responden `404`.
- HSTS está presente en respuestas HTTPS.
- No hay secretos en logs, imágenes ni repositorio.

---

## 2. Credenciales y administradores

### Problema actual

- `adminLM@ultimamilla.local` es la única cuenta activa con rol administrativo.
- `ADMIN_EMAIL` y `ADMIN_PASSWORD` están vacíos.
- La contraseña de `adminLM` no se rotó.
- `backend/scripts/e2e_admin.py` crea un administrador de prueba con credenciales fijas; ya está bloqueado fuera de `ENV=development`, pero no debe formar parte de la imagen de producción.

### Pasos

1. Decidir el administrador nominativo de producción. Opciones:

   - **Recomendado:** crear una cuenta nueva con `ADMIN_EMAIL`/`ADMIN_PASSWORD`.
   - Conservar `adminLM` solo si es una cuenta personal válida y se rota su clave.

2. Configurar en el gestor de secretos:

```dotenv
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=<clave-aleatoria-de-16-o-mas-caracteres>
```

3. Arrancar la API una vez con esas variables para que `ensure_admin_user` cree la cuenta si no existe.

4. Rotar la contraseña de la cuenta heredada antes de deshabilitarla. Script propuesto `backend/scripts/rotate_admin_password.py`:

```python
from getpass import getpass
from sqlalchemy import func, select
from app.auth.models import AppUser
from app.auth.security import hash_password, revoke_user_sessions
from app.db.session import SessionLocal

email = "adminLM@ultimamilla.local"
new_password = getpass("Nueva contraseña: ")
with SessionLocal() as db:
    user = db.scalar(select(AppUser).where(func.lower(AppUser.email) == email.lower()))
    if user is None:
        raise SystemExit("Administrador no encontrado")
    user.password_hash = hash_password(new_password)
    revoke_user_sessions(user)
    db.commit()
    print("Contraseña rotada y sesiones revocadas")
```

5. Deshabilitar `adminLM` si no se conserva:

```powershell
cd backend
.venv\Scripts\python.exe scripts\disable_legacy_admins.py `
  --keep-email admin@example.com
# Revisar el dry-run; luego aplicar:
.venv\Scripts\python.exe scripts\disable_legacy_admins.py `
  --keep-email admin@example.com --apply
```

6. Excluir scripts de prueba de la imagen de producción:

```text
# .dockerignore
backend/scripts/e2e_admin.py
e2e/
```

Mantener `e2e_admin.py` solo para desarrollo/CI. Su guard actual ya rechaza `ENV != development`.

7. Verificar:

```sql
SELECT email, role, is_active, token_version
FROM users
WHERE role IN ('admin', 'administrador')
ORDER BY email;
```

Resultado esperado: solo el administrador nominativo activo; cuentas heredadas inactivas y con `token_version` incrementado.

8. Probar login con la contraseña vieja y la nueva. La vieja debe responder `401`.

### Criterios de aceptación

- Un solo administrador activo y nominativo.
- Contraseña en gestor de secretos, no en Git ni en la imagen.
- `adminLM` rotado o deshabilitado.
- Scripts E2E fuera de producción.
- Acceso al panel admin probado con la cuenta nueva.

---

## 3. PII: mover, respaldar y migrar rutas

### Problema actual

- 221 documentos (~59.3 MB) y 7 fotos siguen en el workspace.
- Hay backup externo, pero no cifrado ni traslado definitivo.
- Cambiar `DOCUMENTS_DIR` sin preservar la estructura relativa puede romper `shipment_attachments.file_path` y `users.photo_path`.

### Estrategia recomendada: preservar la estructura relativa

Usar `STORAGE_ROOT` externo y mantener las mismas rutas relativas (`assets/documents`, `assets/usersPictures`). Así las rutas históricas siguen funcionando sin reescribir la base.

```dotenv
STORAGE_ROOT=/srv/lastmile-data
DOCUMENTS_DIR=assets/documents
USER_PHOTOS_DIR=assets/usersPictures
```

La estructura destino queda:

```text
/srv/lastmile-data/
  assets/
    documents/
    usersPictures/
```

### Pasos

1. Abrir ventana de mantenimiento o detener escrituras temporalmente.

2. Crear un backup nuevo, cifrado y fuera del host:

```powershell
# Ejemplo local; en producción usar volumen cifrado y backup off-host
robocopy assets\documents D:\backups\lastmile\documents /E /COPY:DAT /R:1 /W:1
robocopy assets\usersPictures D:\backups\lastmile\usersPictures /E /COPY:DAT /R:1 /W:1
```

3. Generar manifiesto SHA256 y verificar conteos/tamaños.

4. Copiar los archivos al volumen destino preservando `assets/documents` y `assets/usersPictures`:

```powershell
robocopy assets\documents \\nas\lastmile-data\assets\documents /E /COPY:DAT /R:1 /W:1
robocopy assets\usersPictures \\nas\lastmile-data\assets\usersPictures /E /COPY:DAT /R:1 /W:1
```

5. Configurar `STORAGE_ROOT` en el entorno y reiniciar la API.

6. Verificar lectura de un adjunto existente, una foto de usuario y una subida nueva.

7. Confirmar que la aplicación ya no escribe en `assets/` del workspace.

8. Solo después de la verificación y del backup validado, retirar la PII del workspace.

### Si se cambia la estructura de directorios

Hay que migrar las rutas en base de datos. Ejemplo de verificación previa:

```sql
SELECT file_path FROM shipment_attachments LIMIT 20;
SELECT photo_path FROM users WHERE photo_path <> '' LIMIT 20;
```

No actualizar masivamente sin un script idempotente, backup y prueba en staging. La opción de preservar `assets/...` evita esta migración.

### Criterios de aceptación

- La API lee y escribe archivos desde el volumen externo.
- Adjuntos y fotos antiguos siguen disponibles.
- El workspace no contiene PII después de la migración.
- Backup cifrado, con retención y restauración probada.
- Acceso al volumen restringido al usuario del servicio.

---

## 4. Almacenamiento endurecido: AV, S3/MinIO y URLs firmadas

### Problema actual

- Los archivos se guardan en disco local.
- Se validan extensión, tamaño y tipo declarado, pero no se escanea malware.
- No hay URLs firmadas ni backend S3.

### Pasos

1. Definir una interfaz de almacenamiento:

```python
class StorageBackend(Protocol):
    def put(self, key: str, content: bytes, content_type: str) -> str: ...
    def get(self, key: str) -> bytes: ...
    def delete(self, key: str) -> None: ...
    def signed_url(self, key: str, expires_seconds: int) -> str: ...
```

2. Implementaciones:
   - `LocalStorage` para desarrollo.
   - `S3Storage` con boto3 para producción (AWS S3, MinIO, R2 compatible).

3. Configuración:

```dotenv
STORAGE_BACKEND=s3
S3_ENDPOINT=https://s3.example.com
S3_BUCKET=lastmile-documents
S3_REGION=us-east-1
S3_ACCESS_KEY_ID=<secret>
S3_SECRET_ACCESS_KEY=<secret>
S3_USE_SSL=true
```

4. Flujo de subida:
   - Validar tamaño, extensión y MIME.
   - Escanear con ClamAV (`clamd`) antes de persistir.
   - Si está infectado: cuarentena, auditar y responder `422`/`413`.
   - Subir a S3 con clave generada y guardar la clave/URI en la base.
   - No guardar rutas locales absolutas en la base.

5. Descarga:
   - Autorizar primero al usuario (misma regla de propietario/admin).
   - Generar URL firmada de 60–300 segundos.
   - No exponer el bucket públicamente.

6. Migración:
   - Copiar los archivos existentes al bucket.
   - Actualizar `shipment_attachments.file_path` y `users.photo_path` a las nuevas claves.
   - Mantener un modo de lectura dual durante la transición.

7. Pruebas:
   - Archivo EICAR debe ser rechazado/cuarentenado.
   - URL firmada expira.
   - Usuario ajeno recibe `403`.
   - Archivo válido se descarga correctamente.

### Criterios de aceptación

- No hay archivos de usuario en el filesystem del contenedor.
- Antivirus activo en el flujo de subida.
- Descargas mediante URLs firmadas de corta duración.
- Bucket privado, cifrado y con política de retención.
- Migración de archivos existentes verificada.

---

## 5. Proxy, IP real y readiness

### Problema actual

- `get_client_ip()` usa `request.client.host`.
- Detrás de Nginx/Docker todos los clientes comparten la IP del proxy.
- `/health` no comprueba PostgreSQL ni Redis.
- El `lifespan` silencia fallos de base de datos y continúa.

### 5.1 IP real detrás de proxy

1. Agregar configuración de proxies confiables:

```dotenv
TRUSTED_PROXIES=10.0.0.0/8,172.16.0.0/12,192.168.0.0/16
```

2. Implementar resolución segura:

```python
import ipaddress
from fastapi import Request

def _is_trusted_proxy(host: str) -> bool:
    address = ipaddress.ip_address(host)
    return any(address in ipaddress.ip_network(cidr) for cidr in settings.trusted_proxies)

def get_client_ip(request: Request) -> str:
    peer = request.client.host if request.client else ""
    if peer and _is_trusted_proxy(peer):
        forwarded = request.headers.get("x-forwarded-for", "")
        # Tomar la primera IP no confiable desde la derecha
        for candidate in reversed([item.strip() for item in forwarded.split(",")]):
            if candidate and not _is_trusted_proxy(candidate):
                return candidate
    return peer or "unknown"
```

3. Configurar Nginx/Ingress:

```nginx
proxy_set_header Host $host;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
client_max_body_size 12m;
```

4. Nunca confiar en `X-Forwarded-For` si el peer no es un proxy de la lista.

### 5.2 Readiness real

1. Separar endpoints:

```python
@app.get("/health/live")
def live():
    return {"status": "ok"}

@app.get("/health/ready")
def ready(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        if settings.rate_limit_redis_url:
            redis_client.ping()
        current = alembic_version(db)  # comparar con head
        return {"status": "ok", "migration": current}
    except Exception:
        raise HTTPException(status_code=503, detail="No listo")
```

2. Healthcheck del contenedor contra `/health/ready`.

3. No silenciar fallos de DB en el arranque: si readiness falla, el orquestador no debe enviar tráfico.

4. Probar:
   - Con DB arriba: `200`.
   - Detener PostgreSQL: `503`.
   - Redis configurado y caído: `503`.
   - Migración pendiente: `503`.

### Criterios de aceptación

- Rate limiting y auditoría registran la IP real del cliente.
- Un cliente no puede falsear su IP con `X-Forwarded-For`.
- `/health/ready` refleja DB, Redis y migraciones.
- El orquestador no envía tráfico hasta que readiness sea `200`.

---

## 6. Despliegue reproducible

### Problema actual

- No hay Dockerfile, compose ni Nginx versionados.
- CI no ejecuta E2E ni levanta Redis.
- Las migraciones y el backup dependen de pasos manuales.

### 6.1 Dockerfile multi-stage (propuesta)

```dockerfile
# Frontend
FROM node:20-alpine AS frontend
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Backend
FROM python:3.12-slim AS backend
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN useradd --create-home --uid 10001 appuser
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ .
RUN chown -R appuser:appuser /app
USER appuser
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health/ready')"
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### 6.2 Compose (propuesta)

```yaml
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_DB: ${POSTGRES_DB}
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB"]
      interval: 5s
      retries: 10

  redis:
    image: redis:7-alpine
    command: ["redis-server", "--appendonly", "yes"]
    volumes:
      - redisdata:/data

  api:
    build: .
    env_file: .env.production
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_started
    volumes:
      - /srv/lastmile-data:/srv/lastmile-data
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health/ready')"]
      interval: 30s
      retries: 3

  web:
    image: nginx:1.27-alpine
    volumes:
      - ./dist:/usr/share/nginx/html:ro
      - ./deploy/nginx.conf:/etc/nginx/conf.d/default.conf:ro
    ports:
      - "443:443"
    depends_on:
      - api

volumes:
  pgdata:
  redisdata:
```

### 6.3 Migraciones y arranque

- Ejecutar `alembic upgrade head` como job previo al despliegue, no desde cada worker.
- Hacer backup de la base antes de migrar.
- Verificar `alembic current` contra `alembic heads`.
- Probar rollback con la imagen anterior y un backup restaurado.

### 6.4 CI/CD

Añadir al workflow:

- Servicio Redis.
- `REDIS_URL` para el test del limitador.
- `RUN_POSTGRES_INTEGRATION=1`.
- Job E2E con backend/frontend y una cuenta de prueba creada por un seed de test (nunca `e2e_admin.py` en producción).
- Escaneo de imagen y SBOM.
- Smoke test post-deploy.

### Criterios de aceptación

- `docker compose up` desde un checkout limpio levanta DB, Redis, API y web.
- Las migraciones se aplican automáticamente y de forma idempotente.
- `/health/ready` funciona como healthcheck.
- E2E y tests de integración bloquean el pipeline.
- Secretos fuera de la imagen y de Git.
- Rollback probado.

---

## 7. Checklist de go-live

### Antes de desplegar

- [ ] `ENV=production` y `AUTH_SECRET` seguro en gestor de secretos.
- [ ] `/docs`, `/redoc` y `/openapi.json` desactivados.
- [ ] HSTS y cabeceras de seguridad verificadas.
- [ ] Administrador nominativo activo; `adminLM` rotado/deshabilitado.
- [ ] Scripts E2E fuera de la imagen de producción.
- [ ] PII movida a volumen cifrado y backup restaurado en staging.
- [ ] Archivos existentes y nuevos probados desde el volumen.
- [ ] Antivirus/URLs firmadas/S3 configurados.
- [ ] IP real detrás de proxy y rate limiting probados.
- [ ] `/health/ready` responde `503` con DB/Redis caídos.
- [ ] Docker/Nginx/compose versionados.
- [ ] CI con backend, migraciones, Redis y E2E.
- [ ] Backup de base y plan de rollback.

### Después de desplegar

- [ ] Smoke test: login, dashboard, creación, adjunto, QR, puja, admin.
- [ ] Revisar logs con `X-Request-ID`.
- [ ] Verificar que no hay PII en el contenedor.
- [ ] Confirmar que no hay secretos en logs.
- [ ] Revisar tasa de errores 5xx y latencia.
- [ ] Confirmar backup automático del volumen y de la base.

---

## 8. Orden de ejecución y estimación

| Bloque | Esfuerzo aproximado | Dependencias |
|---|---:|---|
| Configuración/secretos | 0.5–1 día | Ninguna |
| Credenciales/admin | 0.5 día | Configuración |
| PII/volumen y migración | 1–2 días | Ventana y backup |
| AV/S3/URLs firmadas | 2–3 días | PII/storage |
| Proxy/readiness | 1 día | Configuración |
| Docker/Nginx/CI/E2E | 2–3 días | Los anteriores |
| Validación y go-live | 1 día | Todo |

**Total estimado:** 5–9 días de trabajo técnico, más la ventana de migración de datos.

---

## 9. Qué no cerrar todavía

Estos puntos son importantes, pero no deben retrasar los P0:

- Actualización mayor de React Router/Vite (`npm audit`).
- Paginación en frontend.
- Event store como fuente de verdad (outbox).
- CSP estricta con nonces y eliminación total de `innerHTML`.
- Métricas/tracing/alertas centralizadas.
- E2E de creación/carga paso a paso y estados avanzados de QR.

Se pueden abordar después del primer despliegue controlado, siempre que los P0 estén cerrados y exista rollback.
