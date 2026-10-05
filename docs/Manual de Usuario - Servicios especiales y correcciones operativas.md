# Manual de Usuario - Servicios especiales y correcciones operativas

Guía para Operaciones y Administración. Edición: 5 de octubre de 2026. Las capturas usan nombres, folios y cantidades ficticios sobre la interfaz real de DIVOC.

**Antes de empezar:** busca el folio y revisa su estado, ejecución, documentos y pagos. Consolidar y registrar servicios extemporáneos requiere acceso de Administración u Operaciones. La regularización manual está reservada a Administración. Las acciones disponibles dependen del estado del servicio.

## 1. Elegir el procedimiento correcto

| Situación | Procedimiento | Qué revisar |
|---|---|---|
| Viaje fuera de las categorías tarifadas | Foráneo | Kilómetros y conceptos acordados |
| Dos o más reservaciones compartirán viaje | Consolidar traslados | Compatibilidad, capacidad y autorización |
| Cambió un servicio antes de realizarse | Editar la reservación | Horarios, recursos y propuesta aceptada |
| El servicio no se realizará | Cancelar con motivo | Anticipos, documentos y seguimiento administrativo |
| El servicio se realizó y ya existe folio | Regularizar servicio realizado | Evidencia y permiso de Administración |
| El servicio se realizó y nunca tuvo folio | Servicio extemporáneo | Buscar duplicados antes de darlo de alta |

**Resultado esperado:** un solo registro por servicio real, con sus antecedentes y movimientos de dinero identificados. No crees otro folio para eludir una restricción de edición.

## 2. Cotizar y cerrar un foráneo

1. Diseña el servicio y selecciona **Foráneo** en cada tramo aplicable.
2. Abre **Estructura de cotización → Foráneo → Presupuesto COT**. Captura kilómetros cobrables e importe por kilómetro.
3. Usa **Agregar concepto** para hospedaje, viáticos u otros importes expresamente acordados. Evita repetir cargos que ya capturaste en los adicionales generales.
4. Guarda el presupuesto y la estructura de cotización. Revisa total, servicio, descuento e IVA; publica la COT y registra su aceptación.
5. Si cambia el viaje, usa **Importe definitivo** antes del cierre, captura el desglose final y explica el motivo. Si no cambia, se utiliza lo cotizado.
6. Revisa el total definitivo y continúa con cierre, nota y cobro según el manual **Flujo del dinero**. Después del cierre se bloquea modificar el desglose.

**Ejemplo:** 300 km acordados × $12/km = $3,600; hospedaje $1,000: base de $4,600 antes de los porcentajes, descuentos e IVA que correspondan. Incluye el regreso en los kilómetros sólo si fue acordado. DIVOC no calcula automáticamente los kilómetros cobrables desde el mapa ni agrega nocturnidad automática a un foráneo.

## 3. Preparar una consolidación autorizada

1. Entra a **Reservaciones → Consolidar traslados** y selecciona los tramos que compartirán el viaje.
2. Comprueba que sean del mismo cliente, compatibles y aún sin iniciar ni cerrar. Verifica el manifiesto, ascensos, descensos y capacidad de la unidad en todo el recorrido.
3. Revisa los centros de costo. Selecciona **Unidad** y **Chofer**; ordena paradas y ajusta horarios en hora de Ciudad Juárez.
4. Captura el **Total final autorizado (MXN)**. Es el total acordado, incluidos impuestos; no vuelvas a sumar IVA.
5. Registra contacto, fecha, medio y evidencia de autorización. Marca la confirmación sólo después de obtener el acuerdo del cliente sobre pasajeros, ruta, horarios, total y reparto.

![Consolidación de ejemplo: dos reservaciones, cuatro pasajeros y total autorizado](recursos/manuales-456/especial-consolidar.png)

La consolidación conserva los folios y cargos por reservación. **Fusionar servicio** absorbe registros en un servicio principal y tiene otra finalidad. La herramienta admite de 2 a 20 reservaciones; si rechaza una modalidad, documento o anticipo pendiente, resuelve la causa con Administración. No alteres artificialmente el tipo de pago para hacerla pasar.

## 4. Validar el reparto y confirmar el viaje conjunto

1. Pulsa **Validar consolidación** y revisa participantes, pasajeros, porcentajes, centros de costo e importes.
2. Para cuatro pasajeros, uno de RSV-A y tres de RSV-B, el total de $2,585.51 se reparte en $646.38 y $1,939.13. Es un reparto por pasajeros; no es el reparto de abonos por saldo del módulo financiero.
3. Si coincide con el acuerdo, pulsa **Confirmar consolidación**. Conserva el folio operativo CON y los folios originales.
4. Si modificas la propuesta, valida nuevamente. Si hay un conflicto de recursos o una actualización de otro operador, recarga y revisa antes de confirmar.
5. Al terminar realmente el viaje, usa **Registrar cierre conjunto** y revisa la modalidad de cobro. El cierre distribuye los cargos entre las reservaciones participantes; continúa con sus documentos y saldos sin cobrar otra vez el total a cada una.

![Reparto validado: 25% y 75% con suma exacta del total autorizado](recursos/manuales-456/especial-reparto.png)

**Resultado esperado:** una operación compartida y cargos separados que suman el total autorizado. Ante una respuesta incierta, revisa primero las consolidaciones registradas antes de empezar otra.

## 5. Cambiar o cancelar sin perder antecedentes

1. Abre la reservación y revisa estado, tramos vinculados, chofer, unidad, aceptación, anticipos y cierre.
2. Para un cambio previo a la ejecución, actualiza los datos que permita la pantalla y verifica de nuevo disponibilidad y tiempos. Si cambia la propuesta publicada, sigue el procedimiento de revisión y aceptación de la COT.
3. Para un servicio que no se realizará, utiliza **Cancelar** y captura el motivo real. Confirma el resultado en el folio y su bitácora.
4. Entrega a Administración los folios con anticipos, facturas o saldos que necesiten ajuste. La cancelación operativa por sí sola no acredita una devolución bancaria ni sustituye cancelar o corregir documentos.
5. Si el viaje sí ocurrió, usa el procedimiento de regularización cuando sea elegible. Si ya tiene cierre ordinario, solicita la corrección administrativa correspondiente; no vuelvas a registrarlo como histórico.

## 6. Regularizar un servicio realizado con folio existente

1. Administración abre **Regularizar servicio realizado** desde la reservación existente.
2. Confirma cliente, pasajeros, recorrido, chofer y unidad realmente utilizados. Captura inicio y fin reales en hora de Ciudad Juárez.
3. Revisa tarifa antes de IVA, espera, kilómetros y extras, porcentajes pactados y regla de comisión. Registra el **Motivo obligatorio** y la evidencia disponible.
4. Pulsa **Revisar regularización**. Compara cambios, total, pagos previos y saldo. Confirma únicamente si el servicio efectivamente ocurrió.
5. Tras confirmar, verifica la marca **Realizado – regularización manual** y el mismo folio original.
6. Si hay un cobro real pendiente de capturar, usa **Ver regularización / registrar cobro** cuando esté disponible. Si ya está facturado, continúa en Facturación. Nunca dupliques un abono existente.

![Regularización: datos reales de ejecución y motivo sobre el folio existente](recursos/manuales-456/especial-regularizar.png)

![Revisión de regularización: comparar el total y el saldo antes de confirmar](recursos/manuales-456/especial-revision.png)

**Resultado esperado:** corregir la ejecución histórica con auditoría. Regularizar no recibe dinero, no fabrica GPS ni confirmaciones del conductor y no cambia su disponibilidad actual. La comisión mostrada no equivale a un pago al conductor.

## 7. Registrar un servicio extemporáneo y verificar el resultado

1. Busca primero por pasajero, cliente, ruta y fecha. Usa **Reservaciones → Servicio extemporáneo** sólo si nunca existió el servicio.
2. Selecciona cliente cuando corresponda, captura pasajeros y motivo de captura tardía. Agrega cada tramo con origen, destino, programación, inicio y finalización reales.
3. Selecciona chofer y unidad históricos. Define modalidad y condiciones económicas realmente acordadas; no uses una tarifa vigente para reconstruir un acuerdo distinto.
4. Captura únicamente pagos efectivamente recibidos, con importe, fecha, medio y referencia. En cobros conjuntos, usa el mismo identificador y captura en cada tramo sólo su parte.
5. Revisa el resumen antes de confirmar. En CxC verifica vencimiento y saldo; en cortesía íntegra no inventes pagos; en prepago revisa total acordado y recepciones previas.
6. Confirma una sola vez y conserva los folios resultantes. Si hay incertidumbre de conexión, utiliza la recuperación del envío pendiente y busca el resultado antes de crear otro registro.
7. Verifica realizados, cierres, dinero aplicado y saldo. Continúa con nota, factura y cobranza en sus módulos habituales.

![Servicio extemporáneo: alta histórica para un viaje que nunca tuvo folio](recursos/manuales-456/especial-extemporaneo.png)

**Ejemplo:** Ana viajó ayer del hotel al aeropuerto y nunca se capturó el servicio. Registra ayer como ejecución; si pagó hoy, registra hoy como recepción. No marques el viaje como pagado sólo porque terminó.

- Folios existentes revisados para evitar duplicados.
- Autorizaciones, motivo y evidencia identificables.
- Recursos, fechas y participantes corresponden al viaje real.
- Total autorizado, pagos reales y saldo revisados por separado.
- Casos facturados o con ajustes entregados a Administración.
- La política de reparto y tratamiento de propinas continúa sujeta a definición con contabilidad; este manual no la establece.
