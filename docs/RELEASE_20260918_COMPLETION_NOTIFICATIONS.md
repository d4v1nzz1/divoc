# Avisos de tramo y servicio completados

Release: `release-20260918-completion-notifications`.

Desplegado y verificado en Hetzner el 2026-09-18 a las 15:10 UTC (09:10 America/Denver).

DIVOC Ops recibe dos avisos persistentes en la bandeja compartida y mediante el evento `notification:created`:

- **Tramo completado:** folio terminado, siguiente tramo vigente, horario y ruta, con acceso directo a la siguiente reservación.
- **Servicio completado:** todos los tramos vigentes terminaron; muestra el monto efectivamente cobrado al completar el servicio. Suma recibos directos y anticipos, más aplicaciones de pagos de factura correspondientes a estos tramos, sin duplicar anticipos ni contar importes de otros servicios. Un saldo pendiente o presupuesto no se presenta como cobrado.

La creación del aviso comparte la transacción de cierre. Los cierres se serializan por itinerario y las claves únicas impiden duplicados. Cubre cobro por tramo, Todo al Final, cierre anticipado y finalización operativa desde DRIVER/OPS. El tramo final produce el aviso de servicio completado. No genera avisos retrospectivos para cierres anteriores al despliegue.

La migración `20260918160000_completion_notifications` agrega `segment_completed` y `service_completed` al enum de notificaciones. Desplegar API y OPS; aplicar la migración antes de activar API. Una reversión de código debe conservar el enum expandido en el cliente Prisma mientras existan avisos nuevos.

Validación:

- Instalación con lockfile congelado, typecheck integral y build integral aprobados.
- Suite general: 623 pruebas aprobadas.
- Seis pruebas adicionales con PostgreSQL aislado: siguiente tramo, impuestos/propina y total real, idempotencia, Todo al Final, cierre anticipado, cierres simultáneos, rollback, anticipo sin duplicación y pago de factura aplicado parcialmente al servicio.
- Prueba de navegador aprobada para admin, ops y coordinador: tarjetas, monto, ruta y apertura del siguiente tramo. `scripts/verify-completion-notifications.cjs`, con variante `--production`, intercepta todas las llamadas API y no modifica datos reales.

Evidencia de producción:

- Commit activo: `b8562ddcac0ed95a85b741f2f63b0ff9c4395efc`; anterior: `041231ebfa162a5f0613eb8545811c2f64e181cc`.
- Bundle SHA-256: `1504a1f0556f270692fa3a24933bc764ed48e1dded4612e3580d37158d1944d3`.
- Respaldo previo `/backups/divoc_20260918_090504.sql.gz` (2.5 MB), integridad gzip verificada; almacenamiento local porque Restic no está configurado.
- Migración aplicada correctamente antes de recrear API y OPS.
- Imagen API: `sha256:f37c2af3c156a47b6ed4bcba6830edbba12de6cd2e9a50232947b5206dfd6193`; etiqueta OCI del commit comprobada.
- Imagen OPS: `sha256:cd976674ecb9c9f6e2e587d28c17d9d7f2a76f4fee50c5f7db4a00c8f924d3d7`.
- Prueba de navegador sobre los activos publicados aprobada para admin, ops y coordinador, con API interceptada. No se emitieron notificaciones sintéticas a usuarios de producción.
- Salud API/base de datos `ok`, cinco portales HTTP 200 y API sin errores de arranque.
- Imágenes anteriores conservadas como `divoc-rollback-api:pre-completion-notifications-20260918` y `divoc-rollback-ops:pre-completion-notifications-20260918`. Considerar la compatibilidad del enum descrita arriba antes de usarlas.
- Base aislada de pruebas eliminada al terminar; los datos operativos de producción no se modificaron para probar las notificaciones.
