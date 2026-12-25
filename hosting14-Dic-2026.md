# Despliegue en VPS Ubuntu — Envío Fácil (14-Dic-2026)

## Análisis de la solución

| Componente | Tecnología | Puntos clave para despliegue |
|---|---|---|
| **Frontend** | React 18 + Vite 6 + TypeScript (SPA/PWA) | Requiere Node ≥ 20. `npm run build` genera `dist/`. Llama a `/api/v1` en el mismo origen (`src/services/auth/shared.ts:1`); en producción Nginx debe hacer proxy de `/api` al backend. Incluye `public/manifest.webmanifest`, iconos en `public/icons/` y `public/sw.js`; para instalar el icono en el celular debe servirse por HTTPS con certificado válido. La cámara/QR también exige HTTPS. |
| **Backend** | FastAPI + SQLAlchemy 2 + Alembic + Uvicorn, Python ≥ 3.11 | Configuración por `backend/.env`. Con `ENV=production` exige `AUTH_SECRET` propio (≥32 chars) y desactiva `/docs`, `/redoc` y `/openapi.json` (`app/core/config.py:40`, `app/main.py:70`). Rate limit en memoria salvo `RATE_LIMIT_REDIS_URL`. Job de expiración corre en el `lifespan`. Auditoría en `AUDIT_LOG_PATH` (rotación 5 MB). |
| **Base de datos** | PostgreSQL (CI usa PG 16) | 46 migraciones Alembic. No crea tablas al iniciar: hay que ejecutar `alembic upgrade head`. Luego `python -m app.db.seed` carga catálogos y crea el admin inicial desde `ADMIN_EMAIL`/`ADMIN_PASSWORD`. |
| **Uploads** | Disco local (`assets/documents`, `assets/usersPictures`) | Rutas configurables con `STORAGE_ROOT` / `DOCUMENTS_DIR` / `USER_PHOTOS_DIR` (`app/core/config.py:29-31`). En BD se guardan rutas relativas a `STORAGE_ROOT`. FastAPI sirve los archivos autenticados; Nginx no debe exponerlos. Límites: adjuntos 10 MB, evidencias 6 MB. Hay que copiar los archivos existentes y respaldarlos. |
| **Email / Blockchain** | SMTP opcional; `BLOCKCHAIN_ON` solo afecta el recibo | No hay nodo blockchain ni pasarela de pagos real; no requieren infraestructura adicional. |

---

## Pasos para publicar en VPS Ubuntu

### 1. Preparación del servidor

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git nginx postgresql postgresql-contrib python3 python3-venv python3-pip curl ufw certbot python3-certbot-nginx
# Node 20 (solo si compilas el frontend en el VPS)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

- Configura el registro DNS `A` del dominio hacia la IP del VPS.
- Crea usuario de sistema `lastmile` y directorios:

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin lastmile
sudo mkdir -p /opt/lastmile /var/lib/lastmile/storage/assets/documents /var/lib/lastmile/storage/assets/usersPictures /var/log/lastmile
sudo chown -R lastmile:lastmile /opt/lastmile /var/lib/lastmile /var/log/lastmile
```

- Firewall:

```bash
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
```

No abras 8000 ni 5432 al exterior.

### 2. PostgreSQL

```bash
sudo -u postgres psql
```

```sql
CREATE USER lastmile WITH PASSWORD 'CAMBIA_ESTA_CLAVE';
CREATE DATABASE lastmile OWNER lastmile;
GRANT ALL PRIVILEGES ON DATABASE lastmile TO lastmile;
```

Opcional (varios workers del backend): `sudo apt install -y redis-server` y usar `RATE_LIMIT_REDIS_URL=redis://127.0.0.1:6379/0`.

### 3. Código y uploads existentes

```bash
sudo -u lastmile git clone <REPO_URL> /opt/lastmile
# Copia los archivos de uploads existentes (no están en git)
sudo rsync -av /ruta/origen/assets/documents/ /var/lib/lastmile/storage/assets/documents/
sudo rsync -av /ruta/origen/assets/usersPictures/ /var/lib/lastmile/storage/assets/usersPictures/
```

Importante: conserva la estructura relativa `assets/documents/...` y `assets/usersPictures/...` para que coincidan con `file_path` y `users.photo_path` guardados en BD.

### 4. Backend

```bash
cd /opt/lastmile/backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

Crea `backend/.env` (propiedad de `lastmile`, permisos `600`):

```env
ENV=production
APP_NAME=Envío Fácil API
API_V1_PREFIX=/api/v1
DATABASE_URL=postgresql+psycopg://lastmile:CLAVE@localhost:5432/lastmile
CORS_ORIGINS=https://tudominio.com
AUTH_SECRET=<genera con: openssl rand -hex 32>
STORAGE_ROOT=/var/lib/lastmile/storage
DOCUMENTS_DIR=assets/documents
USER_PHOTOS_DIR=assets/usersPictures
AUDIT_LOG_PATH=/var/log/lastmile/audit-events.log
ADMIN_EMAIL=admin@tudominio.com
ADMIN_PASSWORD=<clave fuerte>
EVENTS_SERVICE_TOKEN=<token interno opcional>
RATE_LIMIT_REDIS_URL=redis://127.0.0.1:6379/0
BLOCKCHAIN_ON=1
# Email opcional: EMAIL_ENABLED=true, EMAIL_SMTP_HOST=..., etc.
```

Aplica esquema y seed:

```bash
sudo -u lastmile /opt/lastmile/backend/.venv/bin/python -m alembic upgrade head
sudo -u lastmile /opt/lastmile/backend/.venv/bin/python -m app.db.seed
# Opcional: revisar/desactivar administradores legados antes de abrir
# .venv/bin/python scripts/disable_legacy_admins.py --keep-email admin@tudominio.com
```

Verifica que no haya deriva: `.venv/bin/python -m alembic check`.

### 5. Servicio systemd del backend

Crea `/etc/systemd/system/lastmile-api.service`:

```ini
[Unit]
Description=Envío Fácil API (FastAPI)
After=network.target postgresql.service

[Service]
User=lastmile
Group=lastmile
WorkingDirectory=/opt/lastmile/backend
ExecStart=/opt/lastmile/backend/.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 2
Restart=always
RestartSec=5
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now lastmile-api
```

Nota: con `--workers 2` cada proceso ejecuta su propio job de expiración y su propio rate limiter en memoria; si no usas Redis, considera `--workers 1` o acepta límites por worker.

### 6. Frontend

```bash
cd /opt/lastmile
sudo -u lastmile npm ci
sudo -u lastmile npm run build
```

El resultado queda en `/opt/lastmile/dist` (solo SPA; los prototipos HTML legacy de la raíz no se publican). El build copia `manifest.webmanifest`, `sw.js`, `icons/` y los demás archivos de `public/`. No necesitas definir `VITE_API_BASE_URL` si usas el proxy `/api` en Nginx.

### 7. Nginx + HTTPS

Crea `/etc/nginx/sites-available/lastmile`:

```nginx
server {
    listen 80;
    server_name tudominio.com;

    root /opt/lastmile/dist;
    index index.html;

    client_max_body_size 20m;

    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /manifest.webmanifest {
        types { application/manifest+json webmanifest; }
        default_type application/manifest+json;
        add_header Cache-Control "no-cache";
        try_files $uri =404;
    }

    location = /sw.js {
        add_header Cache-Control "no-cache";
        try_files $uri =404;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/lastmile /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d tudominio.com
```

Certbot añade el bloque 443 y la redirección HTTP→HTTPS. Las ubicaciones explícitas de `/manifest.webmanifest` y `/sw.js` evitan que el fallback de la SPA los intercepte y garantizan el tipo MIME del manifest y que el service worker no quede cacheado.

### 8. Verificación

```bash
curl -fsS https://tudominio.com/health
curl -fsSI https://tudominio.com/manifest.webmanifest
curl -fsSI https://tudominio.com/sw.js
sudo systemctl status lastmile-api
sudo journalctl -u lastmile-api -n 50
```

Prueba login, subida/descarga de un adjunto, foto de perfil, credenciales del admin y un flujo con QR desde móvil (requiere HTTPS).

Para probar el icono de acceso directo: abre `https://tudominio.com` en Android con Chrome, entra al menú ⋮ y elige **Instalar aplicación** o **Agregar a pantalla principal**; en iPhone abre la URL en Safari, pulsa **Compartir** y elige **Agregar a pantalla de inicio**. El icono debe abrir la aplicación en modo independiente y respetar el redireccionamiento de sesión/rol.

### 9. Respaldos y operación

- BD: cron diario con `pg_dump -Fc lastmile > /backups/lastmile_$(date +%F).dump`.
- Uploads: respaldo de `/var/lib/lastmile/storage` (idealmente `rsync`/snapshot).
- Logs: `/var/log/lastmile/audit-events.log` + `journalctl`.
- Actualización: `git pull`, `.venv/bin/pip install -r requirements.txt`, `alembic upgrade head`, `npm ci && npm run build`, `systemctl restart lastmile-api`, `nginx -s reload`.

### Puntos críticos detectados

- No subir `backend/.env`, `dist/`, ni `assets/documents/*` / `assets/usersPictures/*` (ya están en `.gitignore`).
- `AUTH_SECRET` debe ser único y seguro; con `ENV=production` la API no arranca si falta.
- Mantén la ruta relativa de los uploads al migrarlos o los adjuntos existentes darán 404.
- HTTPS es obligatorio para que funcione la cámara (QR) en navegadores móviles.
