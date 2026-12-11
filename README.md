<<<<<<< HEAD
# lastmile
lastmile
=======
# Envío Fácil frontend

Interfaz React, Vite y TypeScript. Requiere Node.js 20 o superior.

- `npm install` instala dependencias.
- `npm run dev` inicia Vite.
- `npm run typecheck` valida TypeScript.
- `npm run build` genera producción.
- `npm run test:e2e` ejecuta Playwright; requiere backend y Vite activos (ver `e2e/README.md`).
- Menú inferior: `/app/home`, `/app/buscar`, `/app/crear`, `/app/chat`, `/app/perfil`.
- Las rutas de features usan `React.lazy`; solo el shell, login, registro y home quedan en el bundle inicial.
- `template.css` es un manifiesto de los 36 bloques CSS legacy separados por feature en `src/styles/legacy`; la carga sigue siendo global.
- `template.js` no se importa; es material histórico.
- `src/legacy/` solo conserva documentación; los prototipos HTML históricos están fuera de esa carpeta.
- CI: `.github/workflows/ci.yml`. Inventario: `docs/INVENTARIO_FEATURES.md`.
>>>>>>> a81a34d (chore: importar solución Envío Fácil (backend y frontend))
