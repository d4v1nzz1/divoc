# Manual de Usuario - Reportes y control administrativo

Guía exclusiva para **ADMIN**. Objetivo: obtener el reporte adecuado, comprender su alcance y revisar el control administrativo sin confundir servicios, facturas, cobros y movimientos generales.

**Antes de empezar:** entra a OPS con tu cuenta ADMIN. Las capturas utilizan datos ficticios; los importes son ejemplos de capacitación. Este manual complementa **Flujo del dinero** y no define políticas contables o fiscales pendientes.

**Caso práctico:** revisa del 1 al 5 de octubre de 2026, dos servicios por $2,320, entradas de $2,320 y salidas de $500. En otro ejemplo, un servicio de $1,160 tiene un cobro parcial de $580 y comisión reconocida de $150.

## 1. Elegir el reporte según la pregunta

1. Abre **Reportes**.
2. Ubica el **Centro integral de exportaciones**. Sus tarjetas se agrupan por Operación, Personas y clientes, Flota, Finanzas, Configuración y Gobierno.
3. Elige el documento que responde a tu revisión. El catálogo ADMIN reúne veinte reportes.

![Centro integral: catálogo de reportes y descargas PDF y Excel](recursos/manuales-admin/reportes-catalogo.png)

| Necesitas revisar | Consulta |
| --- | --- |
| Servicios y fechas de ejecución | Viajes; Servicios e ingresos. |
| Saldos y documentos de clientes | Estados de cuenta; Facturas. |
| Cobros registrados | Pagos. |
| Gastos y desempeño de unidades | Rentabilidad por unidad; Combustible; Gastos de flotilla; Patrimonial. |
| Ingresos y egresos generales | Movimientos contables. |
| Situación gerencial | Estado de resultados; Balance general; Flujo de efectivo. |
| Cambios, accesos o exportaciones | Auditoría, exclusiva ADMIN. |

El reporte de servicios, una factura emitida y un pago registrado representan hechos distintos. No sumes sus totales como si fueran ingresos adicionales del mismo servicio.

## 2. Definir período y generar la consulta

1. Debajo del catálogo, selecciona **Tipo de reporte**: Viajes, Ingresos, Combustible, Por unidad o Por pasajero.
2. Elige Diario, Semanal, Mensual o **Rango libre** y revisa **Desde** y **Hasta**. Para el ejemplo usa 01/10/2026 a 05/10/2026.
3. En Viajes o Ingresos, elige **Fecha del período**: **Realización (finalización)** para ubicar el servicio por su cierre, o **Programación** para ubicarlo por la fecha programada.
4. Aplica los selectores disponibles de chofer, unidad, categoría o pasajero. En Por unidad y Por pasajero debes seleccionar el elemento.
5. Pulsa **Generar**. Después de cambiar filtros, vuelve a generar antes de comparar los resultados.

![Consulta de viajes: período elegido y dos servicios ficticios](recursos/manuales-admin/reportes-periodo.png)

**Ejemplo:** un servicio programado el 30 de septiembre que finalizó el 1 de octubre puede quedar en períodos distintos según **Fecha del período**. Conserva el mismo criterio al comparar dos archivos. Programado original/base migrada, programación vigente e inicio real son columnas diferentes.

## 3. Descargar y leer el documento DIVOC

1. Confirma los filtros actuales y vuelve a la tarjeta del reporte.
2. Pulsa **PDF** para lectura o impresión, o **Excel** para revisión tabular. Los reportes Viajes e Ingresos también ofrecen **CSV** al generar la consulta; Comisiones tiene su propia descarga CSV.
3. Abre el archivo y revisa título, fecha de generación, filtros y resumen antes de compartirlo.
4. En PDF, recorre todas las páginas: las tablas amplias continúan por grupos de columnas, repitiendo la referencia de fila. Una fila larga puede continuar en otra página.
5. En Excel, revisa las hojas, encabezados y filtros. Los números conservan su tipo para permitir análisis; las fechas de datos se identifican en UTC.

![Ejemplo del reporte de ingresos con diseño documental DIVOC](recursos/manuales-admin/reportes-documento.png)

**Alcance de filtros:** cada tarjeta aplica sólo los filtros que admite. Los directorios y el tarifario no son consultas del período de viajes. El selector Categoría de esta pantalla corresponde a Viajes. Comprueba los filtros impresos en el documento; no asumas que una exportación reproduce cualquier filtro de otra pantalla.

Para exportar estados gerenciales con un período definido, usa el Centro integral y sus fechas. Los botones superiores de **Contabilidad** no trasladan el período elegido dentro de sus pestañas. El **Balance general** del Centro integral usa su corte predeterminado; para consultar otro corte en pantalla, utiliza la fecha de Balance General en Contabilidad. En Auditoría, el filtro **Recurso** de la lista no se traslada a su botón de exportación: verifica el archivo completo.

Si una exportación supera el límite y pide reducir el período o los filtros, divide la revisión en intervalos más pequeños. Si aparece vacía, confirma fechas, criterio de fecha y filtros antes de concluir que faltan registros.

## 4. Revisar movimientos generales sin duplicar registros

1. Abre **Contabilidad → Movimientos** y busca el ingreso o egreso existente.
2. Si se trata de un movimiento general nuevo y corresponde registrarlo aquí, pulsa **Nuevo movimiento**.
3. Elige Tipo y **Categoría**, captura **Monto (MXN)**, **Fecha**, **Forma de pago** y **Descripción**. Completa unidad, chofer o URL de comprobante cuando correspondan.
4. Revisa los datos y guarda. Comprueba que aparezca una sola vez en la lista.

![Movimiento general de ejemplo: papelería por $200, aún sin guardar](recursos/manuales-admin/reportes-movimiento.png)

Los cobros de servicios y los gastos registrados en sus módulos tienen su propio flujo. No vuelvas a capturarlos como movimientos generales sólo para hacer coincidir un reporte. Antes de corregir o eliminar, identifica el registro de origen; la eliminación de un movimiento solicita confirmación y no puede deshacerse desde esa acción.

## 5. Comparar resultados, balance y efectivo

1. En Contabilidad, abre **Estado de Resultados** y elige el período para revisar ingresos, gastos y utilidad gerencial.
2. Abre **Balance General** y revisa su fecha de corte, activos, pasivos y capital estimado.
3. Abre **Flujo de Efectivo**, define el período y revisa entradas, salidas y flujo neto.
4. Contrasta las cifras con los registros de origen y la nota explicativa que presenta cada estado.

![Flujo gerencial ficticio: $2,320 de entradas, $500 de salidas y $1,820 netos](recursos/manuales-admin/reportes-flujo.png)

**Ejemplo:** $2,320 − $500 = $1,820 de flujo neto. Ese flujo no demuestra por sí solo la utilidad del período ni el saldo bancario conciliado. Estos estados son gerenciales y reflejan los datos registrados y el alcance descrito por DIVOC.

**Propinas:** revisa los importes identificados por el sistema y sus pendientes. La política de reparto y su tratamiento contable/fiscal siguen pendientes con contabilidad. Este manual no autoriza un porcentaje, retención o entrega automática.

## 6. Revisar comisiones al cobrar

1. En Reportes, abre **Comisiones al cobrar**.
2. Selecciona **Desde** y **Hasta**. Revisa total reconocido y servicios con datos pendientes.
3. En cada fila compara folio, chofer, cobrado, base sin IVA/propina, porcentaje, comisión y estado.
4. Pulsa el folio para revisar el servicio de origen si hay una diferencia. **Por definir** requiere completar o revisar la información; no equivale a cero.
5. Descarga el CSV si necesitas revisar el detalle fuera de DIVOC.

![Comisiones: cobro parcial con $150 reconocidos y otro servicio por definir](recursos/manuales-admin/reportes-comisiones.png)

**Ejemplo:** base de $1,000 y comisión de 30% dan una comisión potencial de $300. Si se han cobrado $580 de un total de $1,160, se reconoce 50%: $150. El ejemplo no establece una tarifa universal; el porcentaje debe corresponder al servicio. Reconocer comisión en el reporte no confirma que ya se haya pagado al conductor.

## 7. Investigar una diferencia con su origen

1. Identifica reporte, período, filtros, folio y monto que difieren.
2. Revisa si estás comparando programación, realización, facturación o cobro. Confirma también zona horaria cuando uses fechas exportadas.
3. Consulta el servicio, nota, factura, abono o movimiento que originó el importe. Un cambio se corrige en ese flujo.
4. Abre **Auditoría** para revisar quién registró o modificó el recurso y cuándo. Filtra por acción y fechas; abre el detalle del evento.
5. Después de la corrección autorizada, genera nuevamente el reporte y guarda la versión revisada.

Auditoría es de sólo lectura y las exportaciones pueden generar su propio evento de consulta/exportación. Editar un Excel descargado no modifica los datos de DIVOC.

## 8. Lista de cierre administrativo

- El título del reporte responde a la pregunta de revisión.
- Período, criterio de fecha y filtros están comprobados en pantalla y archivo.
- Todos los grupos de columnas, páginas y hojas fueron revisados.
- Servicios, facturas y pagos no se contaron varias veces.
- Los movimientos generales no duplican cobros o gastos de otros módulos.
- Los importes **Por definir** y las diferencias tienen seguimiento.
- La política de propinas pendiente no se sustituyó por una suposición.
- El documento revisado se comparte sólo con destinatarios autorizados. El acceso a este manual y su descarga requieren ADMIN.
