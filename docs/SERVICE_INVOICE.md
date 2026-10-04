# Invoice — cuenta del servicio

## Resumen inicial de consulta

La cuenta abre en **Resumen**, con operación/cierre separados, saldo de cargos
cerrados, cotizado aceptado, pagos atribuibles y anticipos sin aplicar. Reutiliza
el preview del servidor; los controles sólo navegan a las secciones existentes.
No hay una nueva confirmación de cobro ni cálculo financiero en el navegador.

El total parcial nunca se presenta como definitivo. Abonos compartidos sin
atribución muestran **Por conciliar**; los anticipos cancelados siguen visibles.
Las solicitudes en otra moneda se consultan individualmente, sin presentar su
agregado como MXN. Un error de actualización oculta los importes previos hasta
reintentar. La cuenta sin tramos y la cotización ausente tienen estados explícitos,
sin ampliar la admisión de cuentas por parte de la API actual.

COORDINADOR conserva anticipos/notas y no recibe accesos a facturas ordinarias.
Los vencimientos permanecen en sus documentos: el resumen no cambia los plazos,
la base del anticipo, el reparto de abonos, propinas o comisiones.

Verificación específica: `scripts/verify-account-overview.cjs`, 48 combinaciones
de ocho escenarios, tres roles y dos anchos, con carga/error/reintentos y refresh.
Las respuestas son sintéticas y no se escriben datos de negocio. La regresión
existente `scripts/verify-invoice-accounts.cjs` conserva sus recorridos completos.

## Administración central de cuentas

El menú **Invoice** (`/invoice`) muestra directamente el listado de cuentas
de servicios con cotización aceptada, con buscador, filtros y tarjetas. No hay
pantalla intermedia ni botón «Abrir Invoice». Seleccionar una cuenta abre su modal
de administración; cerrarlo devuelve al listado y conserva sus filtros.
Las tarjetas de Cotizaciones y Reservaciones abren ese mismo modal directamente
en su cuenta. La aceptación
habilita la cuenta por consulta; no crea otro saldo ni un documento fiscal.

La lista permite buscar servicio, cotización, tramo o cliente; incluye paginación
y filtros de cierres pendientes/sin cierres pendientes. Este filtro describe los
cierres, no el estado del pago. Las cuentas fusionadas se consultan en el servicio
destino. El detalle reúne:

- Tramos y cierre: corte parcial o terminación anticipada y Waiting Time.
- Notas: emisión por tramo o pasajero, distribución, PDF e historial/cancelación.
- Facturas y pagos: registro de CFDI/borrador, evidencia y abonos, usando los
  editores y las rutas de Facturación. Los conceptos nuevos se limitan al servicio
  abierto; una factura previa compartida identifica el importe de todo el documento.
- Anticipos: solicitudes activas y canceladas, recibos, aplicación y saldo sin
  aplicar. Registrar recibido conserva idempotencia y trazabilidad existentes.
- Historial: los últimos 100 eventos operativos/financieros de sus tramos. Los
  documentos y sus pagos mantienen su detalle en las pestañas correspondientes.

ADMIN/OPS administran facturas. COORDINADOR conserva cierre, notas y anticipos
según los permisos de sus rutas actuales; no obtiene acceso a facturas fiscales.
No se permiten cambios de cuenta o cierre del modal durante una escritura.

Los pagos aplicados directamente a cargos se cuentan una vez. Los abonos a una
factura que pertenece íntegramente a la cuenta también reducen su saldo, sin
inventar reparto por tramo. Si una factura incluye otras cuentas y solo está
parcialmente pagada, se señala explícitamente: no se atribuye su abono completo a
cada cuenta. Al liquidar el documento compartido sí se reconoce la parte de cada
cuenta, sin duplicar anticipos ni tramos ya pagados. No hay migración ni reescritura
de pagos históricos para esta presentación.

API de consulta: `GET /api/invoice-accounts` (search/state/page/limit, máximo 50)
y `GET /api/invoice-accounts/:id`. Todas las escrituras reutilizan los servicios
financieros existentes. Las consultas de la lista y la vista previa usan snapshot
consistente; una búsqueda o apertura no genera factura, nota ni pago.

Verificación: `scripts/verify-invoice-accounts.cjs` y
`scripts/verify-service-invoice.cjs` interceptan todas las APIs para probar también
los assets publicados sin movimientos financieros reales. Las pruebas PostgreSQL
usan exclusivamente la base local `divoc_invoice_test`.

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

### Directorio de cuentas en Invoice

El menú muestra directamente las cuentas. La tabla de escritorio y las tarjetas
móviles abren la misma administración; al volver se conservan los filtros.

- Cliente exacto con búsqueda por razón social o nombre comercial, y opción
  Sin empresa vinculada.
- Alta desde/hasta, Este mes, Mes anterior y Todo el periodo; orden reciente o
  antiguo. Alta corresponde a la primera aceptación registrada de las versiones
  aceptadas de la cotización, en horario de Ciudad Juárez. No es la fecha del
  servicio ni la emisión del CFDI. Las cuentas sin aceptación fechada se muestran
  al final, sin inventar una fecha, y se excluyen de un periodo acotado.
- Todas, En operación, Por cerrar, Por cobrar y Por conciliar son vistas de
  trabajo que pueden superponerse. Por cerrar exige operación finalizada sin
  cierre financiero; Por conciliar incluye anticipos sin aplicar y abonos
  compartidos sin atribución. Los contadores respetan los demás filtros.
- Importes cerrados, pagos, saldo y anticipos sin aplicar abarcan todas las
  páginas de la selección y se separan por moneda. Se mantiene el cálculo de
  cobros existente; esta mejora no registra movimientos financieros.
- Hasta diez vistas guardadas por usuario en este navegador; no se sincronizan
  entre dispositivos. Los filtros de fecha, orden y cierres se despliegan bajo
  demanda en móvil.
- API con los mismos permisos ADMIN/OPS/COORDINADOR; selector de clientes en
  `/api/invoice-accounts/clients`. Consulta consistente en lotes de 200 cuentas
  antes de paginar para mantener exactos los totales y pendientes.

- Suite general API y pruebas de permisos/validación.
- PostgreSQL local aislado: seis tramos, WT, corte parcial, cierre anticipado,
  preservación de cotización/cierres, concurrencia, reversión de fallos,
  anticipos y descuentos globales.
- `scripts/verify-service-invoice.cjs`: interfaz real para tres roles a
  1440/390 px, con API y sockets interceptados, sin escribir datos productivos.
