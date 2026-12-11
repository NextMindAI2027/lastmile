# Legacy UI — migración completada

**Estado:** completada el 2026-12-01.

`src/legacy` ya no contiene HTML, behaviors, JSON ni helpers legacy. Solo se
conserva este documento como registro histórico de la migración.

```text
Archivos legacy:        0
Consumidos por React:   0
Huérfanos:              0
```

No se deben agregar nuevas pantallas ni archivos a esta carpeta. Cualquier
código nuevo debe implementarse directamente en React.

## Olas completadas

| Ola | Alcance | Estado |
|---|---|---|
| 0 | Login | ✅ |
| 1 | Registro, cambio de clave y cierre de sesión | ✅ |
| 2 | Notificaciones, dashboards, shell y vistas internas | ✅ |
| 3 | Creación/carga de viaje, incidentes, timeline, pujas, pujar flete y grid | ✅ |
| 4 | QR, fotos, chat, adjuntos, wallet, blockchain y compartir QR | ✅ |
| 5 | Panel admin, monitores, presentación, modelos 3D, diagrama, navegación dual, registro invitado y confirmación | ✅ |

## Verificación final

```bash
node node_modules/typescript/bin/tsc -b --pretty false
node node_modules/vite/bin/vite.js build
node scripts/legacy-report.mjs --strict
```

Resultados:

- TypeScript: sin errores.
- Build de Vite: correcto.
- Inventario legacy: 0 archivos, 0 huérfanos.
- `legacy:check`: correcto.

Las herramientas `legacy:report`, `legacy:check` y `legacy:clean` se conservan
para detectar una reintroducción accidental de código legacy.

## Deuda fuera de esta carpeta

La migración de `src/legacy` no elimina estas deudas preexistentes:

- `SettingsView` todavía usa `HTML_OLD/Templates_PEND/settings.html`.
- Varias pruebas de navegador usan API mockeada; falta un smoke test E2E contra backend real.
- El bundle principal supera el umbral de 500 kB.
- Algunas pantallas standalone conservan datos demo o flujos simulados propios del wireframe.

## Regla final

- No agregar archivos a `src/legacy`.
- No introducir `dangerouslySetInnerHTML` para nuevas pantallas.
- Ejecutar `legacy:check` en cada cambio que toque UI.
- Mantener la documentación de arquitectura actualizada.
