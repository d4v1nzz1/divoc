# Entrega: regularización manual de servicios realizados

Publicado en Hetzner el **30 de septiembre de 2026 a las 08:49:50 UTC**.

- Acceso: [Reservaciones en OPS](https://ops.cdivoc.com/reservaciones) → abrir reservación → **Regularizar servicio realizado**.
- También disponible desde el detalle de Centro Operativo.
- Permiso: **ADMIN**, conforme a la aclaración del usuario sobre Gerencia/Dirección.
- Reporte: [Comisiones al cobrar](https://ops.cdivoc.com/reportes/comisiones).
- Guía funcional: [REGULARIZACION_MANUAL.md](REGULARIZACION_MANUAL.md).

## Comportamiento entregado

Recupera la reservación existente conservando ID, folio, itinerario y antecedente de cancelación. Permite capturar chofer, unidad, ejecución real, ruta, categoría, cliente, pasajeros, tarifa, espera, kilómetros adicionales, cargos extraordinarios, motivo obligatorio, observaciones y evidencias privadas.

El resultado se presenta como **Realizado – regularización manual**, manteniendo estado canónico completado para facturación. La vista previa muestra diferencias e importes; la confirmación escribe ejecución, cierre y auditoría en una transacción. Unicidad, reintentos y controles de concurrencia evitan duplicados.

Conserva anticipos, pagos y documentos. Un servicio pendiente de cobro mantiene saldo; se pueden registrar abonos reales antes de facturar desde la regularización y, posteriormente, desde Facturación. Todo al Final incorpora únicamente el saldo pendiente del tramo regularizado.

Comisiones reconocidas **al cobrar**, proporcionales a cada abono sobre base sin IVA ni propina. El porcentaje queda confirmado en la captura y almacenado. Los cierres ordinarios nuevos también conservan sus condiciones; registros anteriores sin una regla histórica confirmada se muestran pendientes de regla. El reporte no crea pagos al chofer.

Los casos con consolidación/fusión/archivo, no-show, operación en curso o correcciones incompatibles con cierres/documentos requieren su procedimiento correspondiente. Los anticipos cancelados o devueltos y los cobros antiguos sin aplicaciones completas requieren conciliación antes de regularizar.

## Código y artefactos

- Commit publicado: `ed1863715302f338af73ac66fe17f73b703a26a3`.
- Tag: `release-20260930-manual-regularization`.
- Rama: `feat/manual-regularization-20260930`.
- Base productiva: `1784b2955569ccd7a65db17daed80755263c8766`.
- Código local: `C:/Users/dangu/AppData/Local/Temp/divoc-regularization-20260930`.
- Bundle: `deliverables/divoc-release-20260930-manual-regularization.bundle` en la carpeta principal del proyecto. Es incremental y requiere el commit base indicado.
- SHA-256: `598b43ec9071efb7326dcb5c891b30230b3d51bb48bb1421c6b1e8e5fe567c2b`.

El cambio se preparó en un worktree sobre la versión realmente desplegada. Conserva consolidaciones, horarios reales, Gantt, servicios extemporáneos y los cambios previos productivos. Los trabajos pendientes del directorio principal se preservaron.

## Validación

- Compilación del monorepositorio completa, incluidos API y todos los portales; comprobación de tipos de API después de los ajustes finales.
- **821 pruebas generales aprobadas**; 64 casos condicionados omitidos en esa ejecución.
- **12 pruebas específicas contra PostgreSQL aislado aprobadas**: identidad/auditoría, modalidades, anticipos, abonos, comisión por período de cobro, facturación, permisos revocados, concurrencia, rollback, evidencia inmutable, adicionales/pasajeros y Todo al Final.
- Recorridos de navegador en escritorio y móvil sobre compilación local y archivos publicados: formulario, vista previa, confirmación explícita, recuperación tras recarga con la misma clave y cobro. Las API de esos recorridos se interceptaron con fixtures.
- Siete archivos de OPS publicados comparados mediante SHA-256 contra la compilación local validada.
- API productiva verificada con consultas autenticadas: filtro de regularización, reportes de viajes/ingresos/comisiones, detalle y vista previa sobre una reservación real sin confirmar cambios.
- Rechazo 403 para cuentas reales OPS, Coordinador, Chofer y Cliente; rechazo 401 sin autenticación.
- Cero regularizaciones creadas por el smoke de producción.
- Cinco portales HTTP 200, API/DB saludables y API/OPS sin reinicios al verificar.
- En los 37 registros JSON revisados tras la activación final: cero errores/fatales y cero respuestas 5xx de aplicación.
- Conductores, Cliente, Pasajero, sitio público, PostgreSQL y Caddy conservaron imagen y hora de inicio.

Una comprobación inicial esperaba exclusivamente 403 para tokens construidos con un rol distinto al de su cuenta y recibió 401; activó reversión preventiva con cero regularizaciones. Se corrigió el smoke para usar cuentas reales y aceptar rechazos de autenticación/autorización; la activación final pasó todos los controles. Se observaron 502 transitorios durante recreación de la API; la comprobación de salud pasó antes de activar OPS.

## Migración y respaldos

Migración aditiva aplicada: `20260930120000_manual_regularization`. Total: 87 migraciones aplicadas.

Respaldo ensayado: `/backups/divoc_20260930_024433.sql.gz`, aproximadamente 8.5 MB. Se restauró en PostgreSQL temporal aislado y se ejecutó la migración con la imagen nueva. Antes/después coincidieron: **396 reservaciones, 9 cierres, 1 factura, 8 pagos, 0 aplicaciones y $18,562.98 de total de cierres**. El contenedor temporal fue retirado.

Respaldo inmediato anterior a migrar: `/backups/divoc_20260930_024848.sql.gz`, 8.5 MB, gzip y checksum verificados.

SHA-256: `de4e3b5afe21381491059ff1e83452fa2ef4bcbbaf08c606cb9174bb138d3ed0`.

También se verificó `/backups/divoc_20260930_024940.sql.gz` antes de la activación final. Los respaldos permanecen en Hetzner; Restic remoto no está configurado. Las evidencias nuevas se almacenan en PostgreSQL y quedan incluidas en los respaldos de base de datos. Espacio libre al terminar: 12 GB.

## Recuperación

Imágenes anteriores retenidas:

```text
divoc-rollback/divoc-api:pre-regularization-20260930
divoc-rollback/divoc-ops:pre-regularization-20260930
```

Override remoto: `/home/divoc/regularization-rollback.yml`.

Para detener nuevas regularizaciones, establecer `MANUAL_REGULARIZATION_ENABLED=false` y recrear la API. Conservar lectores, historial y cobros de registros ya confirmados. Si ya existen regularizaciones, corregir hacia adelante: no restaurar automáticamente el respaldo ni activar lectores antiguos que omitan sus saldos.

Scripts y resultados remotos bajo `/home/divoc/regularization-*`. Evidencia local, capturas y registros en `.logs/regularization/` y `.logs/*.log` del worktree. La primera regularización real queda a cargo de un ADMIN sobre el folio correspondiente.
