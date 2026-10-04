# D09 — Nuevos abonos de factura con reparto revisado

Primera unidad local sobre `140c025`, rama `feat/invoice-payment-allocation-20261004`.
Implementado localmente. Sin despliegue ni modificación de abonos históricos.

## Alcance

- Facturas emitidas en MXN con cargos conciliables: propone repartir el nuevo
  abono proporcional al saldo de cada cargo. Usa centavos enteros y mayores
  restos; empates se resuelven por identificador estable. N05: dos cargos de
  522, abono de 100, reparto 50/50 y saldo 472 en cada cargo.
- Operador ADMIN/OPS puede ajustar el destino y revisar nuevamente. Antes de
  guardar ve cuenta, tramo, pasajero, saldo, aplicación y saldo posterior.
  Cada cargo debe aparecer una vez; importes no negativos, suman el recibo y
  no exceden saldos. COORDINADOR no adquiere permisos de facturación.
- `POST /api/invoices/:id/payments/preview` no escribe. Confirmación usa el
  endpoint de pago existente con `allocationReview` y hash de versión/saldos/
  destinos. Guarda un Payment, aplicaciones con invoiceId + passengerChargeId,
  saldo de factura y auditoría en una transacción Serializable. Sin migración.
- Reintentos comparan importe, fecha, forma, referencia/notas y destinos. Una
  revisión obsoleta requiere revisar saldos. OPS conserva el comando incierto en
  sessionStorage; reintenta con su clave original, también al revisar tras conflicto.
- Cargos totalmente cubiertos permiten liquidar su servicio aunque la factura
  compartida aún tenga saldo. Cuenta, comisiones y regularizados leen las mismas
  aplicaciones; no agregan una segunda atribución virtual para estos pagos.
- Historial de factura muestra las aplicaciones por tramo/pasajero.

## Compatibilidad y límites

No redistribuye abonos existentes. Facturas sin líneas o con abonos anteriores
sin atribuir conservan el registro anterior con aviso explícito de pago sin
reparto. La conciliación/asignación histórica es otra unidad. También se rechaza
reparto si moneda, devoluciones, vinculación o saldos requieren revisión.

Clientes anteriores de API pueden registrar sin `allocationReview`; siguen
creando un recibo de factura sin distribución. Los lectores históricos no se
modifican. D09 permanece parcial hasta resolver conciliación histórica y las
demás formas de aplicación. No cambia emisión de CFDI, propinas, reconocimiento
de comisiones ni la decisión D06 pendiente sobre remanentes de anticipos.

Publicar API/OPS compatibles y preservar las aplicaciones persistidas durante
una reversión. No restaurar una base anterior encima de nuevos cobros. Revisión
independiente, operador y release concreta permanecen separados.

## Verificación

- 966 pruebas generales API aprobadas, 145 optativas omitidas en esa corrida.
  Después se añadió la protección de devoluciones externas al documento, probada
  en PostgreSQL y recompilada en API/Docker final.
- PostgreSQL: nueve casos nuevos (N05, manual, reintento cambiado, revisión
  obsoleta, destinos inválidos, históricos, liquidación parcial por servicio,
  rollback y carrera, incluida devolución en cargo separado). Regresión:
  17 regularización + 13 INVOICE, cada suite en una base distinta. Total 39.
  Primeras corridas detectaron un fixture incompleto y tiempos insuficientes
  bajo carga; se corrigió el fixture y se ejecutó la suite con un worker/30 s.
- Typecheck de los 11 paquetes aprobado; revisión final API y build OPS tras
  los últimos cambios. OPS: 15 pruebas existentes aprobadas.
- Navegador: 16 casos ADMIN/OPS en 390/1440 px, zona Asia/Tokyo, API sintética:
  reparto con conflicto, ajuste 80/20, respuesta perdida/reintento tras recarga
  y registro anterior sin reparto. 16 recibos, sin duplicidad; cero errores y
  sin desbordamiento. Capturas inspeccionadas. Reproducible con
  `scripts/verify-invoice-payment-allocation.cjs`.
- Docker builder final aprobado y 29 pruebas acotadas dentro de la imagen;
  cinco archivos de implementación idénticos por SHA-256. Imagen
  `divoc-payment-allocation:verify-20261004`, ID
  `sha256:9974a14aee221e3f1f1e42251a7d859e5ff2e9a959142510491cb2a0b596c5e8`.
  Compose aislado PostgreSQL/migración/API: base saludable, migración exit 0,
  health HTTP 200/db ok en puerto 3109. Sin `.env` real ni servicios compartidos.
  Esto no ensaya frontends/proxy ni una release productiva.
- Lint sin scripts: no cuenta como lint validado. Evidencia `.logs/payment-allocation-*`.
  `RUN_PAYMENT_ALLOCATION_DB=1` requiere base propia `payment_allocation_test`,
  puerto 5553. Revisión independiente, operador y release quedan pendientes.
