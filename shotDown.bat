@echo off
setlocal
chcp 65001 >nul
echo Deteniendo BackEnd y FrontEnd...

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ports = @(8000, 5173); foreach ($port in $ports) { $processIds = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique); foreach ($processId in $processIds) { if ($processId -and $processId -ne 0) { Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue; Write-Host ('Detenido puerto ' + $port + ' - PID ' + $processId) } } }"

echo.
echo BackEnd y FrontEnd detenidos.
pause
