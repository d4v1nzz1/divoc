# Vinculación OPS–Clientes: flujo del dinero

Fecha: 5 de octubre de 2026. Base de producción: `665eecf8`.

## Regla principal

La API y PostgreSQL son el registro común. OPS administra; Clientes consulta exclusivamente la cuenta responsable vinculada al usuario. No se copian saldos entre aplicaciones. Una factura, una nota de servicio o un archivo adjunto no acredita por sí mismo la recepción de dinero.

## Flujo y responsabilidades

| Paso | OPS | Portal del cliente | Efecto monetario |
|---|---|---|---|
| Solicitud y cotización | Diseña, publica y vincula cliente, servicio y tramos | Consulta y acepta la cotización | Aún no hay cobro |
| Anticipo | Genera solicitud; registra recepción, fecha, método y referencia | Ve importe requerido, recibido y pendiente | Un solo movimiento recibido; aplicación posterior trazable |
| Servicio y nota | Cierra importes por tramo/pasajero y genera nota | Consulta servicio y nota | Por facturar es informativo; no se suma otra vez al saldo facturado |
| Factura externa | Registra UUID, receptor y responsable; vincula cargos; adjunta PDF/XML | Consulta documento emitido y descarga adjuntos | El anticipo aplicado reduce el saldo de la factura final; el CFDI de anticipo/complemento no crea otra deuda |
| Cobro del saldo | Registra y distribuye abono con los controles e idempotencia existentes | Ve pago, aplicación y saldo actualizado | El mismo cobro no se registra nuevamente por descargar o adjuntar documentación |
| Conciliación y cierre | Resuelve importes sin atribución, cobro directo, diferencias y cierre | Ve los movimientos ya confirmados | Los controles de cierre y conciliación existentes siguen siendo obligatorios |
| Egresos | Administra gastos, pagos a conductores y liquidaciones | No expone gastos ni márgenes internos | No se descuentan egresos internos de la deuda del cliente |

## Cambios de esta entrega

- Adjuntos PDF/XML de hasta 5 MB por archivo, almacenados en PostgreSQL y cubiertos por el respaldo de la base. Una versión vigente por tipo; sustitución auditada con nombre, tamaño y SHA-256. No constituye un archivo histórico de todas las versiones.
- Al crear una factura se abre su detalle para adjuntar archivos. También disponibles en borradores y documentos fiscales de anticipos. Un borrador permanece oculto al cliente hasta registrar su emisión.
- Descargas autenticadas y limitadas a la cuenta responsable. Los enlaces históricos continúan disponibles mientras se sustituyen manualmente por adjuntos; no se descargan automáticamente URLs previas.
- Se corrige la audiencia de las actualizaciones de cobros de facturas y anticipos. El detalle del cliente se actualiza al recibir eventos de facturas/pagos.
- Totales separados por moneda; anticipos y complementos identificados como documentos fiscales; notas de crédito sin etiqueta de vencimiento; aplicaciones históricas visibles.
- Se conserva el flujo de autorización financiera existente: no se introduce un botón que permita al cliente declarar una factura pagada. Tampoco se añade una pasarela bancaria o una nueva conciliación automática.

## Operación diaria

1. OPS registra el ingreso una sola vez y lo aplica desde la cuenta correspondiente.
2. OPS registra el CFDI y adjunta el PDF/XML en «Archivos de la factura».
3. El cliente abre Estado de cuenta, selecciona la moneda y consulta el documento y sus pagos.
4. Al corregir un adjunto se usa «Sustituir»; al corregir dinero se usan las acciones financieras existentes, nunca la carga documental.

## Publicación y reversión

Migración aditiva `20261005210000_invoice_documents`: tabla independiente con clave única factura/tipo y relación a factura. Compilar API, OPS y Clientes antes de activarlos; respaldo previo de la base y etiquetas de las tres imágenes anteriores. La reversión restaura las imágenes anteriores conservando la tabla y sus archivos, sin eliminar datos.

## Criterios de aceptación

- Usuario de otra cuenta, usuario sin cuenta, borrador y cancelación no permiten descargar adjuntos por la ruta de clientes.
- Un archivo inválido o superior al límite no modifica el documento ni el saldo.
- Cobros y aplicaciones mantienen sus comprobaciones financieras e idempotencia.
- Un complemento y una nota de crédito no aparecen como factura vencida.
- MXN y USD nunca se suman en el mismo total.
- API saludable y las dos aplicaciones disponibles en Hetzner después del despliegue.
