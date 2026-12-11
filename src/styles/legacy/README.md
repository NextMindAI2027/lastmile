# CSS legacy separado por feature

`template.css` conserva el `@import` de la fuente Inter y actúa como manifiesto de
los bloques históricos. Cada bloque de pantalla se movió a un archivo propio en
esta carpeta, manteniendo el orden original de cascada.

- `base.css`: variables, tema claro global y reglas compartidas.
- `<feature>.css`: estilos del prototipo correspondiente (adjuntos, chat, panel
  admin, QR, wallet, etc.).

La carga sigue siendo global porque `template.css` se importa desde `main.tsx`.
El siguiente paso, si se busca rendimiento, es importar cada archivo desde su
feature lazy y retirar los bloques que ya no se usan.
