# Consolidación de traslados

Manual de usuario DIVOC · Reservaciones y Operaciones · Versión 25 de septiembre de 2026

## Para qué sirve

La consolidación permite atender en un mismo viaje a pasajeros de dos o más reservaciones del mismo cliente. Cada reservación conserva su folio, sus pasajeros, su referencia administrativa y sus cargos. La unidad y el chofer realizan una sola operación.

Úsela cuando los horarios y recorridos permitan compartir unidad y el cliente haya autorizado tanto el cambio operativo como el importe y su distribución.

**Diferencia con Fusionar servicio:** la consolidación conserva las reservaciones originales y distribuye el cargo entre ellas. Fusionar servicio absorbe registros dentro de un servicio principal. Para conservar cargos separados, seleccione **Consolidar traslados**.

## Ejemplo: cambio de horario y viaje compartido

El cliente tiene dos reservaciones. A corresponde a una persona y B a tres. Originalmente, cada traslado cuesta $2,585.51. El pasajero de A solicita un nuevo horario para el cual DIVOC no dispone de una unidad individual. Operaciones encuentra que puede compartir el traslado B y obtiene autorización del contacto del cliente.

Se acuerda un solo viaje con cuatro pasajeros por un **total final de $2,585.51**:

| Reservación | Pasajeros | Participación | Cargo asignado |
|---|---:|---:|---:|
| A | 1 | 25 % | $646.38 |
| B | 3 | 75 % | $1,939.13 |
| Total | 4 | 100 % | $2,585.51 |

El sistema conserva las tarifas originales como antecedente. El importe nuevo debe ser el total acordado para el viaje compartido; no capture la suma de las tarifas originales si el cliente autorizó pagar un solo traslado.

## Antes de comenzar

Necesita acceso de **Administración u Operaciones**, las reservaciones capturadas, el manifiesto completo de cada una, una unidad y un chofer disponibles, y evidencia de autorización del cliente.

Verifique que:

- Todas las reservaciones correspondan al mismo cliente y tengan categoría, tipo de pago, contrato e impuestos compatibles.
- Ningún tramo haya iniciado, tenga cierre financiero o forme parte de otra consolidación.
- Cada pasajero esté identificado y tenga paradas de ascenso y descenso. Una persona no debe aparecer en dos reservaciones participantes.
- El recorrido y sus tiempos sean realizables, y la unidad tenga espacio suficiente en cada parte del viaje.
- No haya una Nota emitida o solicitud de pago/anticipo pendiente de resolver.

Esta versión admite de **2 a 20 reservaciones**, con CxC, cobro directo por tramo o cortesía. Los esquemas de prepago, cobro directo «Todo al Final» y los servicios foráneos con desglose requieren resolver su tratamiento administrativo antes de usar esta función. No cambie artificialmente el tipo de pago o categoría para evitar una validación; solicite revisión administrativa.

## Cómo consolidar

### 1. Abrir la herramienta

Entre a **Reservaciones → Consolidar traslados**.

La pantalla contiene el formulario para una nueva consolidación y, debajo, las consolidaciones registradas.

### 2. Seleccionar las reservaciones

Busque por folio, cliente o recorrido y marque los tramos que viajarán juntos. Al seleccionar el primero, la lista se limita al mismo cliente.

Revise la cantidad de pasajeros de cada reservación. Se incorpora el tramo seleccionado: un regreso registrado por separado no se agrega automáticamente.

Si falta una reservación, revise su estado, cliente, manifiesto y si ya pertenece a una consolidación. La lista muestra hasta 300 candidatos recientes.

### 3. Registrar los centros de costo

Capture o revise el campo **Centro de costo / referencia administrativa** de cada reservación. Puede indicar, por ejemplo, «Ventas», «Proyecto Norte» o la referencia que el cliente utiliza para identificar su cargo.

El sistema puede proponer información del catálogo de pasajeros. Revísela: la referencia confirmada se conserva con esa participación aunque el catálogo cambie después. El campo no modifica el catálogo de centros de costo.

### 4. Configurar la operación

Seleccione **Unidad** y **Chofer**. Ambos son obligatorios.

Si es cobro directo, seleccione también la **Forma de pago pactada**. El conductor verá esa condición al registrar el cobro.

Revise todas las paradas. Use las flechas para cambiar el orden y ajuste fecha y hora cuando corresponda. Los horarios se capturan en **hora de Ciudad Juárez**. Cada pasajero debe subir antes de bajar, y los horarios deben avanzar según el orden mostrado.

Si la dirección de una parada es incorrecta, corríjala en la reservación antes de consolidar. La herramienta permite ordenar las paradas y cambiar sus horarios; conserva las direcciones de origen.

La validación comprueba ocupación y conflictos registrados. El operador debe comprobar que los tiempos de recorrido y las condiciones de la ruta permitan prestar el servicio.

### 5. Capturar el total final autorizado

Introduzca el **total final autorizado en MXN**, con hasta dos decimales. Este importe incluye los impuestos y conceptos acordados para el traslado consolidado.

Para el ejemplo, capture **2585.51**. El sistema separa los componentes del total y calcula el reparto. No agregue los impuestos una segunda vez.

La distribución se realiza por reservación:

> Cargo asignado = total final del viaje × pasajeros de la reservación ÷ pasajeros totales.

El sistema distribuye cualquier diferencia de redondeo en centavos para que la suma coincida exactamente con el importe autorizado. Si después se muestran cargos por pasajero, se calculan dentro del importe ya asignado a su reservación.

### 6. Registrar la autorización

Capture:

1. Nombre del contacto que autorizó.
2. Fecha y hora de la autorización.
3. Medio: correo, WhatsApp, teléfono o por escrito.
4. Evidencia o referencia verificable del acuerdo.

Ejemplo: «Correo del contacto de Logística del 25/09, asunto Cambio de horario A. Autoriza viaje conjunto de cuatro pasajeros por $2,585.51, distribuido 25 % a A y 75 % a B».

La evidencia se registra como texto o referencia. Esta pantalla no carga archivos adjuntos. Para una autorización telefónica, documente el contacto, la hora y las condiciones expresamente aceptadas.

Marque la casilla que confirma que el cliente autorizó pasajeros, horarios, recorrido, total y reparto. La casilla documenta una autorización que ya obtuvo el operador; no envía una solicitud al cliente.

### 7. Validar y confirmar

Pulse **Validar consolidación**. Revise la tabla de reservaciones, pasajeros, porcentajes, centros de costo e importes.

Si todo corresponde a lo autorizado, pulse **Confirmar consolidación**. Se genera un folio operativo **CON-…** y las reservaciones quedan vinculadas a él.

Si cambia datos de la propuesta, deberá revisar nuevamente la autorización y validar otra vez. Si otro usuario modificó las reservaciones o recursos entre validación y confirmación, recargue y revise las condiciones antes de continuar.

Si la conexión falla al confirmar, reintente con el mismo formulario; el sistema reconoce el reintento y evita crear otra consolidación. Después de una recarga completa, revise primero **Consolidaciones registradas**.

## Durante el traslado

El conductor ve un viaje con el folio **CON-…**, la cantidad total de pasajeros y las paradas compartidas. Registra el avance operativo y la atención de paradas de la forma habitual.

Operaciones y Gantt muestran una sola ocupación de unidad y chofer. Las reservaciones originales permanecen en Reservaciones, identificadas como consolidadas. En su detalle, **Ver consolidación y cierre conjunto** abre el reparto y el control del viaje.

Los pasajeros conservan sus enlaces y folios originales. Pueden consultar su información y la unidad y chofer del traslado compartido.

Una ausencia no cambia automáticamente el reparto autorizado. Si cambian pasajeros, importe o condiciones relevantes, gestione el cambio con el cliente y Administración. No cierre por separado una de las reservaciones participantes.

## Cierre y cargos

### Cuentas por cobrar y cortesía

Cuando el viaje esté completado operativamente:

1. Abra **Reservaciones → Consolidar traslados**.
2. Localice el folio CON correspondiente en **Consolidaciones registradas**.
3. Pulse **Registrar cierre conjunto**.
4. Revise el importe y seleccione la forma de pago.
5. Pulse **Confirmar cierre por…**.

El cierre genera los cargos de todas las reservaciones en una sola operación. En CxC, registrar el cierre no significa que el cliente haya pagado.

### Cobro directo

Al llegar al estado **Finalizando**, el conductor registra el cobro del viaje desde su flujo habitual. El total es el autorizado para la consolidación y no admite propina adicional. Debe registrar la forma de pago realmente utilizada.

Operaciones también puede registrar el cierre conjunto cuando corresponda; en cobro directo esa confirmación registra dinero recibido. No confirme un cobro que aún no ocurrió.

El viaje operativo no genera un cargo adicional. En el ejemplo quedan únicamente $646.38 para A y $1,939.13 para B. Repetir una confirmación de cierre no vuelve a generar cargos.

### Facturación y control administrativo

Use los cargos de las reservaciones originales en el flujo habitual de Notas y Facturación. Puede emitir documentos separados o agrupar partidas compatibles, conservando los folios y referencias de origen.

El centro de costo queda registrado en el cierre y en las partidas de los documentos. El historial de consolidación conserva la autorización y el reparto.

Los reportes operativos cuentan un viaje. El reporte financiero conserva los cierres de cada reservación y suma sus importes: dos cierres no significan dos viajes físicos.

## Deshacer o corregir

Antes de iniciar, abra la consolidación y pulse **Deshacer consolidación**. Confirme la acción.

Las reservaciones conservan sus folios y recuperan los horarios anteriores a consolidar. Quedan confirmadas, **sin unidad ni chofer asignados**: revise disponibilidad y vuelva a asignarlos. El folio CON queda cancelado y la acción permanece en el historial.

Si necesita cambiar las condiciones antes del inicio, deshaga la consolidación y registre una nueva con la autorización actualizada.

Después de iniciar o cerrar el viaje, no se permite deshacerlo. Registre una incidencia y gestione la corrección administrativa correspondiente. La herramienta no cambia automáticamente el importe autorizado al cerrar por esperas, ausencias u otros conceptos posteriores.

## Mensajes frecuentes

| Mensaje o situación | Qué hacer |
|---|---|
| Manifiesto incompleto | Registre todos los pasajeros y sus paradas en las reservaciones. |
| Pasajeros repetidos | Determine a qué reservación corresponde cada persona y corrija el duplicado. |
| Unidad sin capacidad o no disponible | Elija una unidad adecuada y revise su agenda. |
| Conflicto de unidad, chofer o movimiento patrimonial | Revise el horario o seleccione otros recursos. |
| Horarios fuera de orden / descenso antes del ascenso | Corrija el orden y las horas de las paradas. |
| Nota o solicitud de pago pendiente de resolver | Solicite revisión administrativa del documento o anticipo antes de consolidar. |
| Las condiciones cambiaron | Recargue, revise la autorización y vuelva a validar. |
| El tramo pertenece a una consolidación | Abra **Ver consolidación y cierre conjunto**. |
| El viaje ya inició o tiene cierre | Registre una incidencia; la reversión ya no está disponible. |

## Comprobación del caso 1 + 3

- Un folio CON con cuatro pasajeros y una sola asignación operativa.
- Reservación A conserva un pasajero y recibe $646.38.
- Reservación B conserva tres pasajeros y recibe $1,939.13.
- Suma de cargos: $2,585.51.
- Centro de costo y autorización consultables.
- Ningún cargo adicional por el folio CON.
