# D09 — Conciliación de abonos históricos

Unidad sobre `e3835bf`, rama `feat/historical-payment-reconciliation-20261004`.
Implementación local; sin despliegue ni modificación de datos compartidos.

## Alcance

Facturación permite a ADMIN/OPS revisar juntos todos los recibos ordinarios de
una factura que siguen aplicados únicamente al documento. Incluye facturas
emitidas, vencidas y pagadas en MXN, con cargos identificados y saldos coherentes.
La propuesta recorre los recibos por fecha original y, en empate, por identificador
estable de aplicación; distribuye cada importe proporcionalmente al saldo
disponible en centavos. El operador puede indicar destinos distintos y revisarlos
antes de confirmar; cada recibo debe conservar su importe y ningún cargo puede
recibir más de su saldo. Se exige motivo/respaldo y se conserva el actor.

La pantalla muestra la estimación anterior por tramo, las cuentas/pasajeros
propuestos y el saldo antes/después de cada recibo. Advierte que los reportes y
comisiones de las fechas originales pueden cambiar con la atribución confirmada.
No decide las políticas pendientes D03/D14/D15 ni cambia la fecha de reconocimiento.

## Persistencia y lectura

- Migración aditiva `20261004150000_invoice_payment_reconciliation`, sin backfill.
- No crea ni modifica Payment. Conserva importe, fecha, referencia, método,
  clave de recibo y autor originales. No incrementa Invoice.amountPaid ni cambia
  estado, vencimiento o documento fiscal.
- Conserva íntegra la aplicación original a factura. Añade aplicaciones a cargos
  con `sourceApplicationId` y `reconciliationId`; ambas columnas se exigen juntas.
- Las consultas de aplicaciones vigentes a nivel factura usan
  `replacements: { none: {} }`. Una aplicación original con destinos queda como
  evidencia y deja de alimentar la estimación; los lectores por cargo ven solo
  los destinos. El conteo exportado también excluye los originales reemplazados.
  Una suma SQL directa sin este filtro incluiría evidencia y destinos: no es un
  saldo vigente. Los lectores de anticipos no reciben hijos de esta operación.
- InvoicePaymentReconciliation conserva el comando, revisión con estimación
  previa/destinos, motivo, actor y fecha. Su historial rechaza UPDATE/DELETE en DB.
  La misma información se registra en AuditLog en la misma transacción.
- Solo completa Service.paidAt ausente si todos sus cargos quedan cubiertos,
  considerando devoluciones y usando fechas originales de recepción. No sustituye
  un paidAt existente ni utiliza la fecha de conciliación como fecha de cobro.
- Caja/balance conservan el fallback de servicios antiguos pagados sin recibo.
  Se excluyen de ese fallback los servicios con evidencia de cobro por factura o
  cargo, porque Payment ya registra ese ingreso. Corrige una duplicidad de lectura
  que podía aparecer al completar paidAt, sin modificar recibos o asientos.

## Concurrencia y compatibilidad

Preview consistente RepeatableRead. Confirmación Serializable y hash de revisión
sensible a recibos, saldos y ledger; conflicto obliga a verificar/revisar. Comando
durable por UUID: reintento idéntico devuelve el resultado; misma clave con otro
contenido se rechaza. Creación de destinos, comando, paidAt y auditoría es atómica.
Se actualiza únicamente updatedAt de factura para coordinar sus otros escritores.

El reintento de un recibo antiguo continúa cotejándose contra su aplicación
original; no interpreta la conciliación posterior como otro pago. Los clientes
anteriores todavía pueden registrar abonos sin atribuir; una conciliación posterior
los revisa expresamente. La pantalla conserva el comando pendiente en sessionStorage
por usuario/factura y permite verificarlo tras recarga sin cambiar su clave.

No resuelve automáticamente documentos sin cargos, monedas distintas, diferencias
de saldo, devoluciones, recibos de otro tipo o aplicaciones originales ya divididas.
Estos casos permanecen pendientes de revisión; no se reescribe el historial para
hacerlos coincidir. No incorpora aún el comando en Cuenta ni concilia otras clases
de aplicaciones. D09/B2/B4 permanecen parciales.

## Verificación

- 974 pruebas generales API aprobadas antes de la corrección final de lectura de
  caja; 16 pruebas focalizadas de contabilidad/permisos aprobadas después.
- PostgreSQL aislado: 15 pruebas nuevas, 13 Cuenta y 17 regularización aprobadas
  (45 en total). Regularización repetida tras corregir caja. Se comprueban recibos
  y aplicaciones originales intactos, estimación sustituida, períodos de comisión,
  caja/balance antes-después, liquidación parcial, varios recibos, facturas pagadas,
  mezcla de nuevos/antiguos, reintentos, carrera, rollback tardío y exclusiones.
- Typecheck de los 11 paquetes y API final aprobados. OPS build y 15 pruebas
  existentes aprobados. Lint no tiene scripts: no se cuenta como validado.
- 20 recorridos Chrome con API sintética: ADMIN/OPS, 390/1440 px, Asia/Tokyo;
  ajuste manual de dos recibos, conflicto, respuesta perdida/recarga/reintento,
  factura pagada y rechazo por diferencias. Sin errores ni desbordamiento;
  capturas móvil/escritorio inspeccionadas. No sustituye aceptación del operador.
- Docker builder final aprobado y 45 pruebas dentro de la imagen; diez archivos
  coinciden por SHA-256, incluyendo esquema, migración, contratos y lectores.
  Imagen `sha256:38b3f2dee58486e3ee59039547c261b7acb154fff9287eea26eb648aff80e93b`.
- Compose aislado PostgreSQL/migración/API: migración exit 0, health HTTP 200,
  `status=ok`, `db=ok`. No incluye frontends, proxy ni una release productiva.
- Recursos propios de prueba retirados, después de verificar identificador y
  etiquetas. Contenedores compartidos preservados. Sin despliegue.

Evidencia local: `.logs/reconciliation-*`; regresiones de navegador reproducibles
en `scripts/verify-invoice-payment-reconciliation.cjs`. Se corrigieron dos tipos
en las pruebas de permisos antes del build final. Un primer recorrido de navegador
se lanzó antes de terminar el build y leyó assets anteriores; la ejecución válida
usó el build final. Revisión independiente y aceptación humana siguen pendientes.
