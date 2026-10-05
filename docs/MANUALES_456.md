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
