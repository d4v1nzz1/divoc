# B4.2 — Reglas comerciales confirmadas para el reparto

Fecha: 2026-10-04. Evidencia: Daniel respondió **«Confirmo ambas reglas.»** a la
propuesta de extras, descuento y controles de cierre parcial/anticipado, revisión
del operador y conservación de centavos. Esta confirmación resuelve G01/G02;
no se necesita volver a solicitarla para implementar ese alcance.

## G01 — Extras acordados

Cuando exista un tramo identificado y evidencia de ese destino, asignar el extra
a ese tramo. Para extras generales, proponer reparto proporcional a la **tarifa
base de todos los tramos de la cotización aceptada**, mostrando la distribución
antes de guardar. No usar saldo pendiente de cobro ni limitar los pesos al corte.

## G02 — Descuento aceptado

Conservar el **importe absoluto en pesos** aceptado, aunque se haya calculado
originalmente como porcentaje. Proponer reparto por **subtotal cotizado antes del
descuento y del IVA**, incluyendo los cargos de servicio y horario de cada tramo.
Los extras posteriores no reciben automáticamente el descuento. El importe
completo corresponde al alcance original completo; un corte consume sólo la parte
asignada a sus tramos, no todo el descuento de la cuenta.

## Controles confirmados

- Cierre parcial: aplicar conceptos de los tramos realizados; el resto conserva
  su asignación para los cortes posteriores.
- Terminación anticipada: no trasladar extras ni descuento de tramos cancelados
  a los realizados. Un cargo efectivamente incurrido o un descuento condicionado
  a completar el servicio requiere revisar el acuerdo particular. No asumir
  automáticamente cobro, condonación o devolución en esos casos.
- Mostrar concepto, importe, tramo y reparto antes de confirmar. Cualquier cambio
  requiere motivo y debe conservar los totales acordados. Si cambia el acuerdo,
  debe tratarse como tal, sin ocultar diferencias en un ajuste de tarifa.
- Conservar cada importe aceptado con una regla estable y compatible con la
  cotización. El mismo servicio sin cambios debe dar el mismo resultado cerrado
  junto o en varios cortes. No recalcular la distribución al cambiar de corte.

## Ejemplo de aceptación para la implementación

Escenario sin espera, horario ni propina; servicio configurado al 10% e IVA al
16%. Dos tarifas: 1,000 y 2,000. Extras generales aceptados: 300. Descuento
aceptado: 363. La proporción es 1:2 tanto para extras como para este descuento.

| Concepto | Tramo 1 | Tramo 2 | Total completo |
|---|---:|---:|---:|
| Tarifa base | 1,000.00 | 2,000.00 | 3,000.00 |
| Extras | 100.00 | 200.00 | 300.00 |
| Servicio | 110.00 | 220.00 | 330.00 |
| Subtotal antes del descuento | 1,210.00 | 2,420.00 | 3,630.00 |
| Descuento | 121.00 | 242.00 | 363.00 |
| Base después del descuento | 1,089.00 | 2,178.00 | 3,267.00 |
| IVA | 174.24 | 348.48 | 522.72 |
| Total | **1,263.24** | **2,526.48** | **3,789.72** |

Un primer corte sólo por el tramo 1 registra 1,263.24. El tramo 2 conserva su
asignación para después. Si se cancela sin cargos incurridos ni condiciones por
resolver, sus 200 de extras y 242 de descuento no se trasladan al tramo 1 ni
generan por sí mismos una deuda. Si se agregan cargos posteriores, el descuento
aceptado no vuelve a calcularse porcentualmente sobre ellos.

La aritmética de este ejemplo se verificó con Decimal. No prueba un motor de
reparto implementado; los casos de residuos siguen siendo parte de la siguiente
unidad técnica.

## Estado y siguiente unidad

Política comercial de B4.2.b confirmada. Diagnóstico de consulta ya implementado.
La matriz técnica y el primer núcleo ya están implementados y probados para
ordinario v2 sin cambios; falta el adaptador de documentos aceptados en B4.2.c. Después siguen persistencia atómica,
interfaz de revisión y conciliación integral. La confirmación no habilita el
reparto en localhost ni modifica documentos/cierres históricos.

Las decisiones D06 sobre remanentes y D03/D14/D15 con contabilidad permanecen
pendientes. Esta aprobación no amplía permisos ni define el tratamiento fiscal
de propinas, reconocimiento de comisiones u otras políticas ajenas a G01/G02.

Actualización posterior: el adaptador de consulta ya consume documentos aceptados
compatibles sin espera cotizada positiva y expone la propuesta en Realizado.
Ver ACCEPTED_ALLOCATION_PREVIEW.md. Faltan cobertura/evidencia restante y guardado;
no se habilita el consumo del reparto por existir esta consulta.
