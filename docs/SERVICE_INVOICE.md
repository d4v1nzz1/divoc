# INVOICE — cuenta del servicio

La tarjeta aparece al existir una cotización aceptada, en Cotizaciones y en la
pestaña Servicio de Reservaciones. Abre una cuenta por servicio con el cotizado
original, importes por tramo, Waiting Time, impuestos, ajustes, cierres,
documentación y pagos. INVOICE no emite una factura automáticamente.

## Cortes

- **Cerrar tramos realizados:** procesa los cierres faltantes hasta el tramo
  elegido. Conserva la programación posterior y los cierres existentes.
- **Terminar servicio anticipadamente:** realiza el mismo corte y cancela los
  tramos posteriores sin inicio, con motivo. Conserva todos los folios.
- El tramo del corte y los anteriores vigentes deben estar finalizados
  operativamente. Ningún tramo posterior puede haber iniciado o tener cierre.
- Cierres requeridos excluye cancelados, no-show y fusionados. El recibo final
  requiere todos los tramos terminales y todos los ejecutados cerrados.

## Importes y cobro

Los nuevos cierres usan la línea de la cotización aceptada más el Waiting Time
registrado, con el cálculo financiero vigente del tramo. El detalle foráneo usa
su calculador actual. Las cortesías conservan la base cero del flujo existente.
El porcentaje de propina se aplica donde el contrato lo permite; no modifica
cierres previos. Una tarifa de espera ausente bloquea el cierre.

Los extras y descuentos globales de una cotización requieren distribución en
los cierres individuales existentes, desde Cierre y documentos. INVOICE bloquea
el cierre automático de esos importes pendientes para no ignorar descuentos ni
atribuir extras a tramos no realizados. Luego permite la terminación usando los
cierres guardados. Los servicios consolidados conservan su flujo de consolidación.

CxC no registra pagos al cerrar. El cobro directo exige confirmar expresamente
la recepción del importe y usa la forma de pago mostrada. Todo al Final admite
terminación anticipada; un corte parcial no adelanta su cobro.

Los anticipos se aplican mediante el libro existente, únicamente al tramo
correspondiente. Al cancelar tramos se cancelan sus solicitudes de pago y se
conservan recibos y aplicaciones. La cuenta muestra anticipos sin aplicar para
conciliación; no ejecuta devoluciones ni reasignaciones automáticas.

## Consistencia

Los endpoints de vista previa y confirmación requieren ADMIN, OPS o COORDINADOR.
Zod valida los datos. La confirmación vuelve a calcular los importes en una
transacción serializable y compara la versión revisada. Cierres, cancelaciones,
solicitudes de pago y auditoría se confirman juntos o se revierten juntos.
Una clave por confirmación evita duplicados y rechaza su uso para otro comando.
Los eventos de Operaciones, conductor y pasajero se emiten después del commit.
No se envían correos.

La vista se obtiene de las entidades existentes. No hay una segunda tabla de
facturas ni migración. El historial del corte se guarda en auditoría
(`service_invoice`) y la terminación en eventos de cancelación.

## Verificación

- Suite general API y pruebas de permisos/validación.
- PostgreSQL local aislado: seis tramos, WT, corte parcial, cierre anticipado,
  preservación de cotización/cierres, concurrencia, reversión de fallos,
  anticipos y descuentos globales.
- `scripts/verify-service-invoice.cjs`: interfaz real para tres roles a
  1440/390 px, con API y sockets interceptados, sin escribir datos productivos.
