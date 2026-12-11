# ADR 0001: migración strangler de la UI legacy

- **Estado:** aceptado y ejecutado
- **Fecha:** 2026-12-01
- **Contexto:** el frontend React convive con pantallas heredadas en
  `src/legacy` (HTML, behaviors imperativos y metadatos).

## Contexto

La aplicación fue construida inicialmente como HTML/JavaScript y luego se migró a
React de forma incremental. Para evitar una reescritura masiva, varias páginas
React funcionan como contenedores de markup y behaviors existentes.

En el momento de iniciar la ola 5:

- `src/legacy` contenía 19 archivos.
- 18 eran consumidos directa o indirectamente por React.
- 9 archivos de features importaban desde `src/legacy`.
- Quedaba un helper legacy compartido: `shipmentNavigation.ts`, usado por `panelAdmin.behavior.ts`.
- Las olas 0 a 4 estaban completas.

## Decisión

Adoptar una estrategia **strangler**:

1. Congelar `src/legacy` para funcionalidades nuevas.
2. Migrar por pantalla o flujo, priorizando uso y riesgo.
3. Eliminar HTML, behavior y JSON cuando la versión React esté completa.
4. Documentar inventario, criterios de salida y estado en
   `src/legacy/README.md`.

El orden acordado es:

1. Autenticación y sesión.
2. Shell principal y dashboards.
3. Flujos de envíos y pujas.
4. Operación: QR, fotos, chat, wallet y adjuntos.
5. Administración y pantallas demostrativas.

## Consecuencias

**Positivas**

- Menor riesgo que una reescritura total.
- Entrega incremental de valor.
- Criterios objetivos para retirar deuda técnica.
- Inventario y validación automatizada de archivos huérfanos.

**Negativas**

- Convivencia temporal de dos paradigmas de UI.
- Duplicación de estilos y lógica durante la transición.
- Mayor costo de revisión mientras existan behaviors imperativos.

## Resultado

La migración terminó el 2026-12-01:

- Olas 0 a 5 completadas.
- `src/legacy` sin HTML, behaviors, JSON ni helpers.
- Inventario final: 0 archivos legacy, 0 huérfanos.
- `tsc -b`, build de Vite y `legacy:check` correctos.

## Cumplimiento

- `npm run legacy:report`: inventario y consumidores.
- `npm run legacy:check`: falla si hay archivos legacy sin consumidores.
- `npm run legacy:clean`: elimina solo archivos sin consumidores.
- `npm run build`: validación de TypeScript y Vite antes de retirar una pantalla.
- Revisión de la tabla de olas en `src/legacy/README.md` en cada migración.
