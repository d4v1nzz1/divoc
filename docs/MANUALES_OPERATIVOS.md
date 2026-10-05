# Manuales operativos del Centro de Aprendizaje

Daniel autorizó crear los tres primeros manuales recomendados y publicarlos
directamente en Hetzner. Esta unidad agrega contenido al catálogo existente;
no modifica operaciones, API, permisos, datos, fórmulas ni el portal del conductor.

| Manual | Pasos | Capturas | Archivo publicado |
| --- | --- | --- | --- |
| Operación diaria y despacho | 7 | 5 | `/manuales/operacion-diaria-y-despacho.v1.html` |
| Solicitudes, cotizaciones y reservaciones | 7 | 7 | `/manuales/solicitudes-cotizaciones-y-reservaciones.v1.html` |
| Trabajo del conductor | 8 | 7 | `/manuales/trabajo-del-conductor.v1.html` |

Las tres guías incluyen destinatario, requisitos, un caso práctico, pasos con
nombres reales de controles, resultado esperado, recuperación de errores y
lista de comprobación. Hay 17 capturas originales y 19 apariciones: dos vistas
del conductor también ilustran la coordinación. Flujo del dinero permanece
disponible y es la referencia para los cálculos y documentos financieros.

## Evidencia y límites del contenido

- Capturas de los archivos JS/CSS publicados, con todas las solicitudes API
  interceptadas. `scripts/capture-operational-manuals.cjs` no utiliza credenciales
  reales ni crea registros de negocio. La toma de solicitud se simula en memoria.
- Un mismo caso ficticio recorre solicitud, propuesta, asignación y ejecución.
  La finalización a crédito y el cobro directo se identifican como variantes.
- Algunas capturas muestran formularios antes de confirmar; no constituyen
  evidencia de que sus comandos hayan sido ejecutados en producción.
- Importes de ejemplo: tarifa $1,000, IVA $160 y total $1,160 MXN, sin propina.
  No se convierten en tarifas o políticas universales. Reparto de propinas y
  tratamiento fiscal mantienen su validación pendiente con contabilidad.
- Solicitudes/cotizaciones distingue borrador, publicación, envío y aceptación;
  explica CORP, padrón, asignación de pasajeros y reservación generada.
- Operación distingue asignación, confirmación del conductor, avance real y
  cierre administrativo; una hora estimada no sustituye evidencia de ejecución.
- Conductor explica teléfono/contraseña, estados, Waiting Time, paradas,
  variantes de terminación, cobro real, método de pago y recuperación incierta.
- El manual del conductor se consulta desde OPS y puede compartirse como HTML
  autónomo o enlace estático. No requiere otorgar acceso de OPS al conductor.
- Los manuales son capacitación, no aceptación de operadores ni cierre de los
  pendientes financieros del plan maestro.

## Fuentes verificadas

- OPS: `CentroControl.tsx`, `Operaciones.tsx`, `Reservaciones.tsx`,
  `Solicitudes.tsx`, `NuevaCotizacion.tsx`, `Cotizaciones.tsx` y sus componentes.
- Conductores: `Hoy.tsx`, `TripDetail.tsx`, `CobroDirecto.tsx`, `Perfil.tsx`,
  `Login.tsx`; fixtures existentes de diseño, Gantt y cobro.
- Fuentes Markdown: los tres archivos `docs/Manual de Usuario - … .md`.
- Generador: `scripts/build-operational-manuals.py`. Reutiliza estilo y controles
  del manual financiero v1 e incrusta cada PNG; no descarga dependencias.
- Capturas y manifiestos: `docs/recursos/manuales-operativos/`.
- HTML: copia de entrega en docs y copia publicada en `apps/divoc-ops/public/manuales/`.
  Catálogo único: `apps/divoc-ops/src/components/learning/manuals.ts`.

## Validación de entrega

`scripts/verify-operational-manuals.cjs` verifica las tres guías a 1440/390 px:
catálogo de cuatro manuales, búsqueda por tema, regreso conservando el filtro,
índice, imágenes, ampliación/Escape, impresión, descarga por SHA-256 y lectura
del archivo sin red. Usa `X-Frame-Options: DENY`, igual que producción.
`scripts/verify-learning-center.cjs` conserva la regresión del manual financiero,
error/reintento y los tres roles de OPS. Evidencia final en
`docs/evidencia/manuales-operativos/`.

Al publicar cambios de contenido futuros, usar una edición y archivo nuevos y
actualizar el catálogo. Conservar los límites reales de cada función.

## Publicación y comprobación final

Release `48ffcfab80f47e4632255add93342b3606ca9912`, tag
`release-20261005-operational-manuals`, publicada en Hetzner el 5 de octubre de
2026. Localhost:5198 actualizado conservando su base de datos. Rama de trabajo:
`feat/operations-manuals-20261005` en el checkout aislado
`C:/Users/dangu/AppData/Local/Temp/divoc-account-overview-20261003`.

Build de producción con TypeScript aprobado; 20 pruebas OPS existentes y 12
recorridos locales aprobados: seis de los nuevos manuales y seis de regresión
del Centro por rol/resolución. Se ajustó el verificador de regreso al buscador
para esperar el frame de restauración de foco existente; no cambió el lector.
La verificación real de Hetzner aprobó las tres guías a 1440/390 px: lectura,
imágenes, índice, Escape de zoom y descarga idéntica por SHA-256. Cero errores
JavaScript y cero escrituras de negocio durante la comprobación final.

Cinco portales HTTP 200, health API correcto y HTML publicados verificados por
hash desde el servidor. Sólo OPS recreado; API, DB y los otros seis contenedores
conservaron imagen y hora de inicio. No se ejecutaron migraciones.

Respaldo verificado antes de activar, identificado en
`/home/divoc/operational-manuals-backup.sha256`. Imagen OPS anterior conservada
como `divoc-rollback/divoc-ops:pre-operational-manuals-20261005`.
Reversión con `/home/divoc/operational-manuals-rollback.yml` superpuesto al compose
productivo y `up -d --no-build --no-deps divoc-ops`; no requiere revertir API/DB.
