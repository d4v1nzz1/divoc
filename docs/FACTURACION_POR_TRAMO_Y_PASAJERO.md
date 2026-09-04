# Facturación por tramo y pasajero

## Regla funcional

La unidad contable interna es la combinación `tramo + pasajero`, porque conserva la trazabilidad de quién viajó y permite distribuir el importe. La unidad documental se elige al emitir:

- **Tramo completo:** cobra el 100 % del cierre del tramo a la empresa. Puede agrupar varios tramos completos de la misma empresa.
- **Por pasajero:** cobra la parte asignada a un pasajero y puede agrupar sus cargos de varios tramos.

Solo los tramos ejecutados y con cierre financiero generan cargos; los cancelados y `no_show` quedan fuera.

La Nota y la factura seleccionan alcance y cargos de forma independiente. Por ejemplo, una Nota puede emitirse por pasajero y la factura consolidar después el tramo completo, o viceversa. Una factura también puede emitirse sin Nota previa.

## Distribución

Al cerrar financieramente un tramo, su importe se distribuye en partes iguales entre los pasajeros asignados. Los centavos restantes se asignan de forma determinista al último pasajero para conservar exactamente el total del cierre.

Operaciones puede editar la distribución, pero la suma debe coincidir con el total del tramo. Una edición nunca reescribe cargos anteriores: crea movimientos de ajuste firmados con motivo y registro de auditoría. Los documentos emitidos mantienen sus importes originales. La distribución se bloquea mientras exista una Nota o factura activa de **tramo completo**, porque un cambio posterior alteraría el desglose que sustenta ese documento.

## Receptor y responsable

- Un documento de **tramo completo** se emite a la empresa del tramo, que también responde por el saldo.
- Un documento **por pasajero** puede emitirse a la empresa o al pasajero registrado.
- Si el receptor es el pasajero, el responsable del saldo se elige al emitir: pasajero o empresa vinculada.
- El portal corporativo muestra solo documentos cuyo responsable del saldo es esa empresa.
- DIVOC registra folio, UUID, PDF y XML producidos por el flujo externo Advans/PAC; no timbra CFDI.

## Estados y acciones

El flujo distingue cuatro hechos independientes:

1. **Cierre financiero:** confirma el importe real del tramo ejecutado y crea los cargos por pasajero.
2. **Nota:** documenta uno o varios cargos del mismo pasajero; no representa un pago ni un CFDI.
3. **Factura / CFDI:** sin UUID se guarda como borrador interno. Solo con UUID se considera emitida.
4. **Pago:** cada abono crea un movimiento con importe, forma, fecha, referencia y usuario. La factura cambia a `paid` únicamente al liquidarse el saldo.

No existe una acción genérica de “marcar cobrado” para CxC con cargos granulares. La cobranza se registra desde la factura para preservar el ledger de pagos. Los cobros directos del chofer son idempotentes: repetir la confirmación devuelve el cierre existente y no duplica el pago.

## Flujo en Operaciones

En **Reservaciones → Cierre y documentos**, cada tramo muestra por separado operación, cierre financiero, Nota, factura y pago. Tras cerrar un tramo, el bloque **Forma de cobro y documentación** permite alternar entre **Tramo completo** y **Por pasajero** para:

- ajustar la distribución antes de emitir documentos;
- seleccionar uno o varios tramos completos y emitir una sola Nota a la empresa;
- seleccionar únicamente los tramos ejecutados de un pasajero;
- emitir su Nota sin esperar el cierre de los demás tramos;
- descargar el PDF desde el historial de Notas;
- continuar a **Facturación**, elegir nuevamente el alcance y crear el borrador o registrar el CFDI.

## Integridad y concurrencia

`PassengerServiceAllocation` identifica la unidad tramo-pasajero. `PassengerCharge` es el ledger append-only y conserva punteros independientes a Nota y factura. `ServiceNoteLine` e `InvoiceLine` son snapshots inmutables.

La emisión reclama todos los cargos en una transacción serializable. Si otro operador usa uno de ellos simultáneamente, la operación completa revierte con conflicto. Un tramo solo puede emitirse como **tramo completo** si ninguno de sus cargos está cubierto por otro documento activo del mismo tipo; esto impide duplicar cobros sobre una cobertura parcial. Cancelar un documento libera únicamente su cobertura correspondiente.

## API

- `GET /api/itineraries/:id/billing-allocations`
- `PATCH /api/services/:id/passenger-allocations`
- `POST /api/itineraries/:id/notes` con `billingScope`, `allocationIds` o `serviceIds`, y `recipient`
- `GET /api/invoices/uninvoiced-allocations`
- `GET /api/invoices/segment-availability`
- `POST /api/invoices` con `billingScope`, `allocationIds` o `serviceIds`, `recipient` y `responsible`
- `POST /api/reservations/:id/financial-close` (el antiguo `/complete` permanece como alias compatible)
- `POST /api/invoices/:id/payments`

Los contratos históricos por servicio o Nota completa permanecen disponibles solo para registros que no tengan asignaciones granulares migradas.

## Despliegue

La migración `20260904090000_add_passenger_granular_billing` crea el ledger y hace backfill de todos los cierres existentes. La migración `20260904102500_reconcile_passenger_allocations` concilia cierres creados durante una ventana de despliegue parcial. La migración `20260904114500_add_document_billing_scope` registra explícitamente el alcance de cada Nota y factura y clasifica los documentos históricos sin pasajero como `segment`. Deben desplegarse junto con API y frontends nuevos, no de forma aislada. Antes del despliegue productivo se recomienda respaldo y una consulta que confirme que la suma de cargos por servicio coincide con `Service.total`.
