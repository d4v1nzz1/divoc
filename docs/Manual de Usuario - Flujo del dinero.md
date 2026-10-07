# Manual de Usuario - Flujo del dinero

DIVOC · Actualizado el 4 de octubre de 2026.

Este manual describe las funciones implementadas. Los pendientes al final no
deben tratarse como funciones disponibles. Acceso: https://ops.cdivoc.com.

## 1. Ubica la cuenta del servicio

1. Entra a **Invoice** y busca por cliente, servicio, cotización o tramo.
2. Abre la cuenta. También puedes entrar desde Cotizaciones, Reservaciones o
   el evento del calendario que tenga el acceso a la cuenta.
3. Empieza en **Resumen** y sigue la acción indicada.
4. Antes de cobrar, distingue estos importes:

| Dato | Qué significa |
|---|---|
| Cotizado aceptado | Lo que el cliente aceptó. No acredita un pago. |
| Cerrado a la fecha | Cargos de los tramos ya cerrados; puede faltar trabajo. |
| Importe definitivo | La cuenta ya reúne las condiciones para presentar un total final. |
| Pagos atribuibles al cierre | Dinero identificado que cubre esos cargos. |
| Saldo | Lo que falta cubrir de los cargos registrados. |
| Anticipos sin aplicar | Dinero recibido aún no asignado a cargos; revísalo por solicitud. |
| Por conciliar | Hay dinero recibido cuyo destino necesita revisión. |

Cada cuenta puede tener varias notas, facturas y pagos. Un documento compartido
puede incluir otras cuentas: revisa su alcance antes de capturar un abono.

## 2. Cotiza y registra la aceptación

1. En **Cotizaciones**, captura cliente, tramos, fechas y tarifas.
2. Revisa la modalidad de pago y la forma autorizada de cobro.
3. Revisa extras acordados, servicio, recargo horario, descuento e IVA en el
   desglose. En el cálculo ordinario vigente, el servicio incluye la espera;
   el descuento se aplica después del recargo horario y antes del IVA.
4. Comprueba el total y las condiciones con el cliente; publica la cotización.
5. Registra la aceptación mediante el flujo disponible, con su evidencia.
6. Abre **Invoice** para dar seguimiento a esa cuenta.

Una cotización publicada/aceptada conserva su documento. Cambiar después un
cliente o una tarifa no reescribe ese acuerdo ni sus cierres anteriores.
Foráneos y consolidados mantienen sus desgloses y recorridos propios.

## 3. Recibe un anticipo de 50% o 100%

1. Abre **Anticipos** dentro de la cuenta.
2. Identifica la solicitud y el tramo. Si corresponde y falta una solicitud,
   usa **Generar solicitud de anticipo**.
3. Revisa **Solicitado**, **Recibido**, **Aplicado** y **Sin aplicar**.
4. Cuando el dinero ya haya llegado, pulsa **Registrar anticipo recibido**.
5. Captura importe real, forma de pago, fecha de recepción y referencia.
6. Revisa y pulsa **Confirmar anticipo recibido** una sola vez.
7. Comprueba el recibo y los importes actualizados.

En nuevas cotizaciones con la base vigente, el porcentaje se calcula sobre el
total aceptado con IVA y cargos acordados. Ejemplo: total $1,160; anticipo de
50% = $580. Los extras posteriores se revisan aparte. Los documentos históricos
conservan su cálculo anterior; revisa la solicitud concreta.

El cierre aplica anticipos a los cargos del tramo correspondiente. No vuelvas
a registrar ese dinero como abono de factura. Cancelar un tramo conserva el
dinero recibido: no ejecuta una devolución ni lo transfiere automáticamente.

## 4. Registra lo realizado

1. Confirma en la operación cuáles tramos terminaron realmente.
2. Revisa esperas, categoría, forma de pago y cualquier diferencia con lo acordado.
3. Si falta evidencia de finalización, registra la evidencia mediante el flujo
   autorizado; la hora programada no sustituye la realización real.
4. Si existe una fecha de pago expresamente pactada, registra el acuerdo con
   motivo/referencia antes del cierre. Un cambio de cliente puede exigir revisarlo.
5. Abre **Tramos y cierre** para preparar el cierre financiero.

Terminar la operación no equivale a cobrar, facturar o pagar al conductor.

## 5. Cierra el servicio: Realizado → Importes → Confirmar

1. En **Realizado**, selecciona **Cerrar tramos realizados** y **Corte hasta**.
   Si el servicio terminó antes de lo previsto, selecciona **Terminar servicio
   anticipadamente** y revisa los tramos que se cancelarán.
2. Resuelve los avisos. No puedes cancelar por este recorrido un tramo posterior
   que ya inició o tiene cierre.
3. Consulta los extras/descuentos aceptados. Si aparece **Propuesta sobre la
   cotización aceptada**, expande **Ver reparto por tramo** para revisar su
   referencia. Si falta evidencia, el sistema explica el motivo.
4. Continúa a **Importes**. Revisa cargos nuevos, espera, servicio, recargo,
   descuento cuando corresponda, IVA y total. Distingue los cierres anteriores.
5. Captura propina sólo cuando esté acordada y el contrato/flujo lo permita.
6. En **Confirmar**, revisa los efectos y captura **Motivo del corte**.
7. En cobro directo, marca **Confirmo el cobro directo recibido** únicamente si
   recibiste el importe y por la forma mostrada. Ese cierre registra el pago.
8. Pulsa **Confirmar cierre**. Revisa el resultado y vuelve a **Resumen**.

**Límite vigente:** la propuesta de reparto global es de consulta. Todavía no
permite guardar el reparto ni desbloquea cierres con globales pendientes. No
compenses el descuento con una tarifa negativa o un ajuste improvisado: solicita
revisión del acuerdo y del reparto.

Cerrar a crédito genera cargos pendientes; no registra un pago. **Todo al final**
no permite adelantar su cobro mediante un corte parcial.

## 6. Emite la nota del servicio

1. Entra a **Notas** en la cuenta.
2. Selecciona los tramos o cargos de pasajeros que correspondan a la nota.
3. Revisa receptor, importes y cobertura antes de confirmar.
4. Genera/consulta el PDF y verifica el historial y el estado de la nota.
5. Para corregirla, utiliza las acciones disponibles y conserva el motivo.

La nota describe lo cubierto; no recibe dinero ni sustituye al CFDI.
La nota final requiere resolver la operación y cerrar lo ejecutado. Si aún hay
tramos abiertos, revisa el alcance parcial del documento.

## 7. Registra la factura y su cobertura

Disponible para ADMIN/OPS según sus permisos.

1. Abre **Facturas y pagos** o entra a **Facturación**.
2. Selecciona los cargos que cubrirá el documento y verifica el receptor.
3. Usa **Registrar factura / CFDI**. Revisa tipo, finalidad, moneda e importes.
4. Si aún no se ha emitido externamente, conserva el estado de borrador.
5. Cuando exista el CFDI, registra sus datos. Guarda y abre el detalle para
   adjuntar PDF y XML; verifica los archivos y su disponibilidad para el cliente
   cuando el documento esté emitido.
6. Verifica qué cargos quedaron cubiertos y cuáles siguen sin factura.

DIVOC registra y vincula el documento; este flujo no timbra un CFDI nuevo por sí
solo. Emitir una factura no recibe dinero. Una cancelación interna tampoco
acredita cancelación externa del CFDI; contabilidad gestiona esa parte.

## 8. Registra un abono y revisa su reparto

1. Abre la factura correcta desde **Facturas y pagos** o **Facturación**.
2. Captura únicamente el dinero nuevo recibido: importe, fecha, forma y referencia.
3. En **Revisar reparto del abono**, verifica cuenta, tramo/pasajero, saldo,
   aplicación y saldo posterior.
4. El reparto propuesto es proporcional al saldo. Si debes cambiar destinos,
   ajusta los importes y vuelve a revisar.
5. Comprueba que las aplicaciones sumen el recibo y no excedan los saldos.
6. Confirma y verifica el historial. Revisa también las otras cuentas si la
   factura es compartida.

Un recibo se registra una vez. Repartirlo entre cargos no crea dinero adicional.
Si el sistema informa incompatibilidad de moneda o saldos, resuélvela antes de
forzar una atribución.

## 9. Asigna abonos anteriores sin cobrarlos de nuevo

1. Si ves **Por conciliar**, abre la factura que originó el aviso.
2. En **Asignar abonos ya recibidos**, revisa recibos y destinos pendientes.
3. Revisa/ajusta la propuesta y captura el motivo requerido.
4. Confirma la conciliación y comprueba los saldos de las cuentas relacionadas.

Esta acción identifica a qué cargos pertenece dinero ya recibido. No es un
segundo cobro y no sustituye una devolución o corrección bancaria.

## 10. Da seguimiento en CxC y calendario

1. Revisa **Pendientes de facturación** y el seguimiento disponible en Invoice.
2. Filtra el pendiente que necesitas resolver: documentación, cobro o conciliación.
3. En el calendario, abre el evento y consulta la cuenta/documento vinculado.
4. Contrasta saldo, moneda, vencimiento y alcance antes de contactar al cliente.
5. Registra evidencia, acuerdos o recordatorios mediante las acciones disponibles.

Para crédito ordinario sin fecha pactada, los días cuentan desde la realización
real del tramo; emitir la factura después no reinicia el plazo. Si falta evidencia,
resuelve **Fecha de cobro por definir**. Los remanentes después de anticipos
conservan su comportamiento vigente hasta cerrar la decisión comercial pendiente.

Una factura parcial o en borrador no elimina deuda de cargos cerrados. Revisa
también **Cierres pendientes de cobro sin factura emitida**. Los totales de
monedas distintas se consultan por separado.

## 11. Consulta costos, propinas y comisiones

1. Abre **Costos vinculados** para consultar combustible y su cobertura.
2. Revisa si una compra pertenece al servicio o es compartida. No asumas que el
   total de una compra compartida corresponde íntegramente a esta cuenta.
3. Consulta propinas capturadas y el reporte de comisiones con tus permisos.
4. Antes de entregar dinero al conductor, concilia lo calculado, lo efectivamente
   cobrado y lo ya entregado mediante el procedimiento vigente de contabilidad.

Esta vista de costos no representa todos los gastos ni un margen neto completo.
Calcular o reconocer una comisión no acredita haberla pagado. La política de
propinas y su tratamiento contable/fiscal están pendientes de contabilidad; no
hay una nueva liquidación de propinas implementada por este proyecto.

## 12. Atiende errores sin duplicar movimientos

| Situación | Qué hacer |
|---|---|
| La cuenta cambió | Actualiza y revisa nuevamente importes y efectos. |
| No llegó la respuesta al confirmar | Usa el reintento de la misma operación que ofrece la pantalla. No captures otro pago. |
| El cierre/pago ya se guardó, pero falló la actualización | Actualiza la cuenta; comprueba el historial antes de repetir. |
| Anticipo sin aplicar de un tramo cancelado | Solicita conciliación; no lo ingreses otra vez. |
| Falta tarifa de espera o evidencia | Completa/revisa el dato con el responsable; no sustituyas el importe por cero. |
| Cotización con globales sin reparto guardable | Conserva el bloqueo y solicita revisión; la propuesta visible no autoriza su aplicación. |
| No aparece una acción | Verifica el estado y tu rol. Coordinación no tiene acceso ordinario a facturas fiscales. |

## Comprobación antes de dar la cuenta por terminada

- Operación resuelta y tramos ejecutados cerrados.
- Notas y facturas con cobertura/receptor correctos.
- Dinero recibido identificado una sola vez y aplicado al destino correcto.
- Saldo, anticipos sin aplicar y conciliaciones revisados.
- Correcciones, cancelaciones y acuerdos documentados.
- Entregas al conductor revisadas por su responsable; no presumidas por el cierre.

**Pendientes de implementación/validación:** guardado del reparto global y sus
variaciones, recepción independiente fuera de los recorridos existentes,
reasignaciones/devoluciones adicionales, liquidación de propinas y aceptación
con operadores. Consulta el plan de implementación para su estado real.
