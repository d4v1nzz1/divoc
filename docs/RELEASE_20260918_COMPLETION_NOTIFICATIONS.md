# Avisos de tramo y servicio completados

Release: `release-20260918-completion-notifications`.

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
