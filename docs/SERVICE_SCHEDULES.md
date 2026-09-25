# Horarios programados y reales

En Reservaciones, abra el detalle del tramo. El bloque **Horarios del servicio** muestra la programación original, la vigente y el inicio real del servicio al cliente, en hora de Ciudad Juárez.

- Administrador, Operaciones y Coordinador pueden ajustar horarios con motivo obligatorio y referencia opcional.
- Pendiente, confirmado, asignado o en curso: **Cambiar horario programado**. Las paradas pendientes se desplazan con el inicio; el fin programado puede ajustarse. Los registros de paradas atendidas se conservan. Los movimientos patrimoniales incompatibles bloquean; los empalmes entre servicios generan advertencias.
- Completado: **Registrar horario real** o **Corregir horario real**. No cambia la programación, las marcas de salida/cierre, los importes ni documentos financieros. El inicio real debe ser anterior o igual al cierre registrado y no puede ser futuro.
- Cancelado, no presentado, fusionado, borrador o archivado: no admite ajustes por este flujo.
- Las programaciones de consolidaciones autorizadas conservan su bloqueo; se gestionan desde Consolidar traslados. Después del cierre sí puede corregirse el inicio real de cada tramo y del viaje operativo, conservando su trazabilidad individual.
- Una versión desactualizada se rechaza: use **Recargar servicio** y vuelva a revisar el ajuste.

La bitácora conserva cada anterior/nuevo valor, usuario, instante de captura, motivo, referencia, estado administrativo/operativo y cambios derivados de fin/paradas. Los reportes de viajes y exportaciones distinguen las fechas; los filtros existentes y la facturación mantienen su base de cálculo.

## Datos anteriores

Los horarios existentes se conservan con la etiqueta **Programación conocida al migrar**: no prueban cuál fue la primera programación. La bitácora anterior sigue consultable. El inicio real desconocido se muestra como **Sin registrar**. Las nuevas altas extemporáneas usan el inicio real capturado por su formulario.

## Contrato técnico

- `Reservation.originalScheduledAt`: inmutable y capturado por trigger en toda inserción.
- `originalScheduleSource`: `captured` o `migration_baseline`; también inmutable.
- `scheduledAt`/`scheduledEndAt`: programación vigente. El trigger impide cambiarlos después de completar.
- `actualServiceAt`: inicio efectivo al cliente; distinto de `startedAt`, que marca la salida a recogida.
- `PATCH /api/reservations/:id/schedule`: unión estricta `kind=scheduled|actual`, motivo, referencia opcional y `expectedUpdatedAt`. Campos extra rechazados.
- Transacción serializable con comparación de versión/estado, evento y auditoría atómicos. Sin editar eventos previos. Un valor idéntico no duplica eventos.
- La edición general de reservaciones rechaza cambios de fechas y dirige a la acción específica; nunca vuelve a escribir horarios desde un formulario antiguo.
- La publicación de mutaciones existente refresca Hub, conductor y demás audiencias autorizadas sin volver a emitir el cierre del servicio.

Migración: `20260925190000_service_schedules`. Es aditiva y permite volver a las imágenes anteriores sin eliminar las nuevas columnas o sus datos.
