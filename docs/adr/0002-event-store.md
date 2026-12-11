# ADR 0002 — Relación entre el event store y las tablas operativas

**Fecha:** 2026-12-02  
**Estado:** aceptado

## Contexto

La solución tiene dos mecanismos de persistencia:

- Tablas operativas como `users`, `shipments`, `bids`, `shipment_incidents`,
  `shipping_routes` y sus tablas relacionadas. Son las que usan los flujos
  transaccionales de la API y las que determinan el estado actual del negocio.
- `event_store`, un registro append-only con `shipment_projection` como modelo
  de lectura. Se alimenta desde el API de eventos y desde algunos flujos
  puntuales, como el registro de usuario.

No todos los flujos escriben eventos y no todas las tablas operativas se
reconstruyen desde el event store. Por tanto, hoy no es correcto afirmar que el
event store sea la fuente de verdad del estado operativo.

## Decisión

1. **Las tablas operativas son la fuente de verdad del estado actual.** Las
   consultas de negocio, la autorización por propietario y los flujos de
   creación, asignación, recogida y entrega se basan en ellas.
2. **`event_store` es un registro histórico append-only** para auditoría,
   integración y reconstrucción de la proyección de lectura. No sustituye a las
   tablas operativas.
3. **`shipment_projection` es un modelo de lectura derivado** del event store.
   Se puede reconstruir con `python -m app.events.rebuild`, pero no es la fuente
   de verdad para los flujos operativos.
4. **La escritura de eventos es explícita.** Los comandos que necesiten dejar
   trazabilidad deben registrar el evento correspondiente; no se asume que toda
   escritura operativa genere un evento automáticamente.
5. **No se permite usar el event store como única fuente para autorizar o
   reconstruir datos operativos** hasta que exista un outbox transaccional y
   todos los flujos escriban por esa vía.

## Consecuencias

- Una base reconstruida solo desde el event store no reproduce necesariamente
  todos los datos operativos.
- La proyección de envíos puede quedar desactualizada respecto de las tablas
  operativas si un flujo escribe solo en una de ellas. Es una deuda conocida.
- Si en el futuro se requiere event sourcing completo, el camino es introducir
  un outbox transaccional y migrar los comandos de escritura de forma
  incremental, no asumir que el event store actual ya lo resuelve.
- Las pruebas y la documentación deben distinguir entre estado operativo
  (`shipments`, etc.) y proyección de eventos (`shipment_projection`).
