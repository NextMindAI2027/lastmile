---
name: version-control
description: Controla la versión semántica del proyecto y actualiza version.json, package.json y package-lock.json. Úsala SIEMPRE que vayas a crear, editar, eliminar, corregir, refactorizar, compilar, commitear o desplegar cualquier archivo del proyecto, antes de finalizar el cambio, para clasificarlo como MAJOR, MINOR o PATCH y ejecutar el incremento correspondiente.
---

# Control de versión obligatorio

Esta skill se ejecuta en cada cambio lógico del proyecto. No des por terminada una tarea que modifique archivos sin haber aplicado y validado el incremento de versión.

## Reglas de incremento

- **MAJOR (X.0.0):** cambios incompatibles en la API (breaking changes).
  - Ejemplos: eliminar o renombrar endpoints o campos obligatorios, cambiar el formato de request/response de forma incompatible, cambiar reglas de autenticación de forma incompatible, eliminar funcionalidades de la API.
- **MINOR (x.Y.0):** nuevas funcionalidades compatibles hacia atrás.
  - Ejemplos: nuevos endpoints o campos opcionales, nuevas pantallas o flujos, nuevas configuraciones, nuevas capacidades que no rompen clientes existentes.
- **PATCH (x.y.Z):** corrección de errores compatible hacia atrás (bug fixes, parches de seguridad).
  - Ejemplos: corregir un cálculo o comportamiento defectuoso, ajustes de UI sin cambio de contrato, correcciones de validación, parches de seguridad compatibles.

## Clasificación

1. Evalúa el conjunto completo de cambios de la tarea como un solo cambio lógico.
2. Si hay varios cambios, aplica la regla de mayor impacto: MAJOR sobre MINOR y MINOR sobre PATCH.
3. Si el cambio no rompe la API ni agrega funcionalidad nueva, usa PATCH. Ante duda genuina sobre un posible breaking change, pregunta al usuario antes de continuar.
4. Aplica un solo incremento por cambio lógico; no incrementes la versión por cada archivo editado.

## Procedimiento

1. Consulta la versión actual desde la raíz del proyecto:
   ```bash
   npm run version:show
   ```
2. Realiza los cambios de la tarea.
3. Clasifica el cambio y ejecuta **uno** de estos comandos:
   - Breaking change: `npm run version:major`
   - Nueva funcionalidad compatible: `npm run version:minor`
   - Corrección o parche compatible: `npm run version:patch`
4. Valida la versión resultante:
   ```bash
   npm run version:check
   ```
5. Verifica que `version.json`, `package.json` y `package-lock.json` tengan la nueva versión sincronizada.
6. Si la tarea incluye compilación, ejecuta `npm run build`. El build actualiza la fecha de compilación en `America/Bogota` y conserva la versión semántica incrementada.
7. En la respuesta final informa: versión anterior → versión nueva, regla aplicada (MAJOR/MINOR/PATCH) y justificación breve.

## Restricciones

- No edites manualmente la versión en `version.json`, `package.json` o `package-lock.json`; usa `scripts/version.mjs` mediante los scripts npm.
- Formato de versión: `YYYY.MM.DD_X.Y.Z` (fecha de compilación + versión semántica).
- No hagas commit ni push sin solicitud explícita del usuario.
