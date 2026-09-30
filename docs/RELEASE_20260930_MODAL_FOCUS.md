# Corrección de foco en formularios de cotización

Base productiva: `bea5b4bb73e8b95d084fa8a85c0ede79d8ea4ca2`.
Rama: `fix/modal-focus-20260930`. Etiqueta: `release-20260930-modal-focus`.

El modal compartido de OPS ejecutaba el enfoque inicial cada vez que cambiaba
`onClose`. Publicar, reenviar y aceptar manualmente una cotización pasan funciones
en línea: cada pulsación recreaba la función y movía el foco al botón Cerrar.
Un espacio posterior podía activar ese botón y cerrar el formulario.

El enfoque inicial y su restauración ahora dependen únicamente de la vida del
modal. El listener de teclado se actualiza con `onClose`, conservando el bloqueo
de cierre mientras el formulario está ocupado y la navegación Tab/Shift+Tab.

## Validación previa

- `pnpm --filter @divoc/ops build`: TypeScript y Vite correctos.
- `pnpm lint`: el repositorio no define tareas lint en los paquetes.
- `scripts/verify-modal-focus.cjs`: componente real, Chrome a 390/1440 px,
  desarrollo con StrictMode y producción. Escritura continua, edición intermedia,
  espacios y saltos de línea, Tab en ambos sentidos, controles deshabilitados,
  cambios de busy, Escape, restauración de foco y reapertura correctos.
- Pruebas aisladas sin solicitudes API ni registros reales.

## Publicación

Pendiente de activación y verificación. Solo requiere reconstruir OPS, sin
migraciones ni cambios de API. Worktree aislado:
`C:/Users/dangu/AppData/Local/Temp/divoc-modal-focus-20260930`.

Imagen de reversión prevista:
`divoc-rollback/divoc-ops:pre-modal-focus-20260930`.
Scripts y registros de publicación: `/home/divoc/modal-focus-*`.
