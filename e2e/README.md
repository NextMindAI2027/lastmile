# Pruebas E2E

Suite Playwright de 31 pruebas en 15 archivos. Cubre:

- Carga de la pantalla de login.
- Registro de un remitente vía API.
- Login desde la UI y llegada al dashboard.
- Cambio de contraseña y revocación del token anterior.
- Login con la contraseña nueva.
- Redirección de rutas privadas sin sesión.
- Carga de dashboard, creación de envío, configuración y QR.
- Creación de un envío vía API, carga de adjunto y lectura en `/shipments/visible`.
- Puja de un transportista aceptada por el remitente, con mensaje automático visible para remitente y transportista en el chat del envío.
- Entrega confirmada, con mensaje automático en el chat del envío que incluye la hora de entrega y un enlace navegable al recibo.
- Recogida por QR, rechazo con devolución, QR de devolución, aceptación del transportador, entrega de devolución, recepción por el remitente y cierre del envío devuelto.
- Ruta con múltiples destinatarios mediante el asistente de carga.
- Recibos: adjuntos, evidencias, calificaciones y cierre desde `receipt-hero` para remitente, transportista y receptor.
- Persistencia del filtro del remitente al cerrar el recibo y las pujas.
- Los dashboards de remitente, transportista y receptor no muestran `Ver QR` para envíos en estado `EN_TRANSITO`.
- Acceso al panel admin con un administrador sembrado para la suite.
- CRUD de usuarios desde el panel admin: crear, editar, cambiar rol y desactivar.
- Persistencia de la configuración de tarifas en backend desde el panel admin.

## Requisitos

1. PostgreSQL con las migraciones aplicadas.
2. Backend en `http://127.0.0.1:8000`.
3. Frontend Vite en `https://127.0.0.1:5173` (o `http://` si no hay certificados).
4. Navegador de Playwright instalado (`npx playwright install chromium`).

## Ejecución

```powershell
# Terminal 1
cd backend
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# Terminal 2
npm run dev -- --host 127.0.0.1

# Terminal 3
npx playwright test
```

Si el frontend usa HTTP o otro host:

```powershell
$env:E2E_BASE_URL='http://127.0.0.1:5173'
npx playwright test
```

## Cobertura pendiente

La base actual no cubre la creación/carga desde la UI paso a paso ni todos los
estados de QR. Esos flujos requieren fixtures adicionales y deben agregarse de
forma incremental sobre esta suite.
