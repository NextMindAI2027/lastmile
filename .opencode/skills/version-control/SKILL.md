---
name: version-control
description: Controla la versión semántica del proyecto, actualiza version.json, package.json y package-lock.json, y registra cada nueva versión en el Historial de versiones del Panel Administrador. Úsala SIEMPRE que vayas a crear, editar, eliminar, corregir, refactorizar, compilar, commitear o desplegar cualquier archivo del proyecto, antes de finalizar el cambio, para clasificarlo como MAJOR, MINOR o PATCH, ejecutar el incremento correspondiente y mantener actualizada la lista de versiones.
---

# Control de versión obligatorio

Esta skill se ejecuta en cada cambio lógico del proyecto. No des por terminada una tarea que modifique archivos sin haber aplicado y validado el incremento de versión y sin haber registrado la nueva versión en el Historial de versiones del Panel Administrador.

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
5. Registra una sola entrada en el Historial de versiones por cada incremento de versión.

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
4. Registra la nueva versión en el Historial de versiones del Panel Administrador creando la migración Alembic descrita en la sección "Historial de versiones del Panel Administrador".
5. Valida la versión y la migración resultantes:
   ```bash
   npm run version:check
   ```
   Desde `backend/`, comprueba que la cadena de migraciones tenga una sola cabeza (`python -m alembic heads`) y, si hay base de datos disponible, aplica las migraciones pendientes (`python -m alembic upgrade head`).
6. Verifica que `version.json`, `package.json` y `package-lock.json` tengan la nueva versión sincronizada.
7. Si la tarea incluye compilación, ejecuta `npm run build`. El build actualiza la fecha de compilación en `America/Bogota` y conserva la versión semántica incrementada.
8. En la respuesta final informa: versión anterior → versión nueva, regla aplicada (MAJOR/MINOR/PATCH) y justificación breve.

## Historial de versiones del Panel Administrador

La opción **Historial de versiones** del Panel Administrador (vista `AdminVersionHistoryView`, endpoint `GET /api/v1/admin/version-history`) lee la tabla `version_history` de la base de datos. La lista se alimenta exclusivamente con migraciones Alembic de `backend/migrations/versions/`, así que cada incremento de versión debe incluir una migración que inserte el nuevo registro; de lo contrario la lista del Panel Admin queda desactualizada.

1. Toma `semantic_version` y `build_date` desde `version.json` (los deja el comando de incremento) y forma `version = "<build_date>_<semantic_version>"`.
2. Ubica la última revisión de Alembic: archivo más reciente en `backend/migrations/versions/` o `python -m alembic heads` desde `backend/`. El siguiente consecutivo continúa la numeración `<AAAAMMDD>_<NNNN>` y `down_revision` es la revisión anterior.
3. Crea `backend/migrations/versions/<AAAAMMDD>_<NNNN>_version_history_<slug>.py` con la plantilla de abajo; `<slug>` resume el cambio en minúsculas con guiones bajos.
4. Usa como `change_type` la regla aplicada (`MAJOR`, `MINOR` o `PATCH`), un `title` breve (máximo 200 caracteres) y `changes` con la lista de cambios relevantes de la tarea.
5. Aplica las migraciones pendientes si hay base de datos disponible y verifica que la nueva versión aparezca en el endpoint `/api/v1/admin/version-history` o en la vista **Historial de versiones** del Panel Administrador.

Plantilla de migración:

```python
"""Register version X.Y.Z in version_history.

Revision ID: <AAAAMMDD>_<NNNN>
Revises: <revisión anterior>
Create Date: <AAAA-MM-DD>
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "<AAAAMMDD>_<NNNN>"
down_revision = "<revisión anterior>"
branch_labels = None
depends_on = None


def upgrade() -> None:
    history_table = sa.table(
        "version_history",
        sa.column("version", sa.String),
        sa.column("semantic_version", sa.String),
        sa.column("build_date", sa.String),
        sa.column("change_type", sa.String),
        sa.column("title", sa.String),
        sa.column("changes", sa.JSON),
    )
    op.bulk_insert(
        history_table,
        [
            {
                "version": "<build_date>_<semantic_version>",
                "semantic_version": "<semantic_version>",
                "build_date": "<build_date>",
                "change_type": "<MAJOR|MINOR|PATCH>",
                "title": "<título breve>",
                "changes": [
                    "<cambio 1>",
                    "<cambio 2>",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute(
        "DELETE FROM version_history WHERE version = '<build_date>_<semantic_version>'"
    )
```

## Restricciones

- No edites manualmente la versión en `version.json`, `package.json` o `package-lock.json`; usa `scripts/version.mjs` mediante los scripts npm.
- No cierres una tarea con incremento de versión sin su migración en `version_history`; la lista del Historial de versiones del Panel Admin debe quedar siempre actualizada.
- Si detectas versiones ya publicadas en `version.json` o en el historial de Git que falten en `version_history`, regístralas en una migración de backfill en orden ascendente y con el `change_type` acorde al incremento aplicado.
- Formato de versión: `YYYY.MM.DD_X.Y.Z` (fecha de compilación + versión semántica).
- No hagas commit ni push sin solicitud explícita del usuario.
