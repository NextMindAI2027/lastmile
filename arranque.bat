@echo off
REM Arranca backend (FastAPI) y frontend (Vite) de Envío Fácil.
cd /d "%~dp0"

echo Verificando entorno...
if not exist "backend\.venv\Scripts\python.exe" (
    echo [ERROR] No se encontro backend\.venv\Scripts\python.exe
    pause
    exit /b 1
)
where npx >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js/npx no esta en el PATH
    pause
    exit /b 1
)

echo.
echo [1/2] Iniciando backend (API) en 0.0.0.0:8000 ...
start "Envío Fácil Backend" /D "%~dp0backend" cmd /k ".venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000"

echo [2/2] Iniciando frontend (HTTPS) en https://localhost:5173 (red local: https://^<tu-IP^>:5173) ...
start "Envío Fácil Frontend" /D "%~dp0" cmd /k "npx vite --host 0.0.0.0 --port 5173 --strictPort"

echo.
echo Esperando a que los servicios respondan...
set /a tries=0
:wait_backend
set /a tries+=1
curl -s -o nul http://127.0.0.1:8000/health
if errorlevel 1 (
    if %tries% GEQ 20 (
        echo [WARN] El backend aun no responde. Revisa su ventana.
        goto frontend_check
    )
    timeout /t 2 /nobreak >nul
    goto wait_backend
)
echo Backend OK: http://127.0.0.1:8000

:frontend_check
set /a tries=0
:wait_frontend
set /a tries+=1
curl -s -k -o nul https://localhost:5173/
if errorlevel 1 (
    if %tries% GEQ 20 (
        echo [WARN] El frontend aun no responde. Revisa su ventana.
        goto done
    )
    timeout /t 2 /nobreak >nul
    goto wait_frontend
)
echo Frontend OK: https://localhost:5173

:done
echo.
echo Solucion en marcha. Cierra las ventanas para detener cada servicio.
pause
