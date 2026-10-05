# Manuales 4, 5 y 6 — Centro de Aprendizaje

Entrega autorizada por Daniel: crear los siguientes tres manuales ilustrados y publicarlos directamente en Hetzner. Edición 5 de octubre de 2026.

| Manual | Pasos | Capturas | Recurso público |
|---|---:|---:|---|
| Servicios especiales y correcciones operativas | 7 | 5 | `/manuales/servicios-especiales-y-correcciones-operativas.v1.html` |
| Flotilla y patrimonio | 7 | 5 | `/manuales/flotilla-y-patrimonio.v1.html` |
| Clientes, pasajeros y autoservicio | 8 | 6 | `/manuales/clientes-pasajeros-y-autoservicio.v1.html` |

El catálogo pasa de cuatro a siete manuales, conservando Flujo del dinero y las tres guías operativas anteriores. Cada guía tiene fuente Markdown, HTML autónomo con imágenes incrustadas, índice, ampliación, impresión y descarga. Las primeras tres guías conservan sus archivos publicados sin cambios.

## Alcance y contenido

- Correcciones: decisión entre foráneo, consolidación, edición/cancelación, regularización de folio existente y alta extemporánea. Autorizaciones, reparto por pasajeros, efecto en saldos y prevención de duplicados.
- Flotilla: expediente, disponibilidad por intervalo o retiro inmediato, intervención, liberación, gastos y combustible. Ejemplo de 400 km / 40 L = 10 km/L; costo estimado separado del dinero pagado.
- Clientes: expedientes internos, cobranza, directorio/manifiesto, portal empresarial y recorrido del pasajero en secciones separadas. Solicitud, aceptación y reservación diferenciadas.

No establece política de propinas ni interpretación fiscal, no cambia permisos o reglas financieras y no implementa funciones nuevas de negocio. Los pendientes del plan financiero continúan en su estado actual.

## Capturas y reproducción

`scripts/capture-special-fleet-client-manuals.cjs` usa las interfaces publicadas con datos ficticios y todos los endpoints API interceptados. No crea clientes, unidades, reservaciones, pagos o intervenciones reales. El mapa del pasajero se muestra expresamente sin disponibilidad de ubicación; no simula GPS real.

Fuentes: `docs/Manual de Usuario - *.md`; capturas y registro en `docs/recursos/manuales-456/`; manifiesto de contenido y SHA-256 en `docs/recursos/manuales-operativos/manuales.json`. Las 16 imágenes corresponden a capturas de navegador, no a ilustraciones inventadas. Los formularios en preparación no representan movimientos guardados.

Generar: `python scripts/build-operational-manuals.py`. Comprobar: `scripts/verify-operational-manuals.cjs` con `OPS_DIST` apuntando al build y `PLAYWRIGHT_MODULE` al módulo de navegador disponible. La búsqueda y el conteo del catálogo ahora se verifican desde el manifiesto, sin suponer sólo tres guías.

## Estado de entrega

Contenido y capturas preparados. Compilación de producción con TypeScript y 20 pruebas OPS aprobadas. Doce recorridos de manuales a 1440/390 px y seis de regresión del Centro con roles ADMIN, OPS y Coordinación aprobados; cero errores JavaScript y cero escrituras de negocio. Imágenes, índice, ampliación, impresión, descargas por SHA-256 y HTML sin conexión verificados. Localhost:5198 actualizado. Evidencia en `docs/evidencia/manuales-456/`. La comprobación productiva se registra al completar la activación.

## Publicación comprobada en Hetzner

Release `112f845b11705ea86cdca338e80309828d75bdde`, tag `release-20261005-manuals-456`, publicada el 5 de octubre de 2026. Los HTML de las seis guías operativas responden HTTP 200 y coinciden por SHA-256 con el manifiesto. La revisión con sesión de lectura en producción aprobó doce recorridos a 1440/390 px: lector, imágenes, índice, ampliación, Escape y descargas. Cero errores JavaScript y cero escrituras de negocio.

La regresión local del manual financiero aprobó otros seis recorridos por rol y resolución, incluyendo foco, descarga y recuperación de errores. Localhost:5198 conserva su base de datos y sirve la misma actualización. Los manuales 7 y 8 siguen pendientes; las decisiones financieras y contables conservan su estado.

Se recreó únicamente OPS. Los otros ocho contenedores conservaron imagen y hora de inicio. Cinco portales respondieron HTTP 200 y API saludable. Sin migraciones.

Respaldo previo verificado: `/home/divoc/manuals-456-backup.sha256`. Imagen anterior preservada como `divoc-rollback/divoc-ops:pre-manuals-456-20261005`. Reversión: superponer `/home/divoc/manuals-456-rollback.yml` al compose productivo y ejecutar `up -d --no-build --no-deps divoc-ops`. No requiere revertir API o base de datos.

Evidencia local y productiva en `docs/evidencia/manuales-456/`. Checkout aislado: `C:/Users/dangu/AppData/Local/Temp/divoc-account-overview-20261003`, rama `feat/manuals-special-fleet-clients-20261005`.
