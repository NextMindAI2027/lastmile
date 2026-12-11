# Espejo SQL histórico — no soportado

Esta carpeta conserva los archivos SQL de las primeras revisiones (`0001`–`0008`)
como referencia histórica. **No es una vía soportada para inicializar una base
de datos**: no incluye el baseline `20261005_0000` ni las revisiones posteriores.

La única vía soportada es Alembic:

```powershell
cd backend
.venv\Scripts\python.exe -m alembic upgrade head
```

Si se necesita una exportación SQL para un entorno sin Alembic, debe generarse
desde la cadena completa y verificarse por separado; no reutilizar estos archivos.
