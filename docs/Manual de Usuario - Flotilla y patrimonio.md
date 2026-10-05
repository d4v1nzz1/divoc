# Manual de Usuario - Flotilla y patrimonio

Guía para responsables de unidades, Operaciones y Administración. Edición: 5 de octubre de 2026. Ejemplos ficticios: unidad DEMO-001 y conductor Carlos Ejemplo. Las capturas no registraron movimientos productivos.

**Antes de empezar:** identifica la unidad por placa, confirma tus permisos y reúne datos vigentes, lecturas de odómetro y comprobantes. Los indicadores económicos son información gerencial; consulta el manual Flujo del dinero para ingresos, cobranza y conciliación.

## 1. Revisar disponibilidad y pendientes de la unidad

1. Abre **Flotilla** y selecciona la unidad por su placa.
2. Revisa estado operativo, capacidad y próximas intervenciones. Comprueba seguros, mantenimiento y registro de línea express cuando aplique.
3. Consulta las alertas de intervenciones vencidas y listas para liberar; abre el registro correspondiente para darle seguimiento.
4. Antes de asignar un viaje, verifica también su horario en Operaciones. Que una unidad esté disponible ahora no garantiza que esté libre para otro horario.

![Flotilla: unidad de ejemplo, disponibilidad y pendientes de cumplimiento](recursos/manuales-456/flotilla-panel.png)

**Resultado esperado:** identificar qué unidad puede operar y qué pendiente requiere atención. Un campo sin datos exige completar el expediente; no demuestra que el documento esté vigente.

## 2. Crear o actualizar el expediente de una unidad

1. Usa **Nueva unidad** para un vehículo que no exista; para uno existente, selecciona su ficha y usa **Editar**.
2. Captura placa, marca, modelo, año, capacidad y demás datos requeridos. Verifica la lectura de odómetro con el vehículo.
3. Completa la información de seguros, vencimientos, mantenimiento y línea express aplicable. Revisa las fotografías de la unidad cuando estén disponibles.
4. Guarda y vuelve a abrir la ficha para confirmar los datos. Evita crear dos unidades por un cambio de placa o un error de captura: revisa primero el expediente existente.

![Expediente de unidad: campos para registrar identidad y condiciones del vehículo](recursos/manuales-456/flotilla-unidad.png)

El estado de la unidad y una intervención patrimonial tienen efectos operativos. Documenta el mantenimiento en **DIVOC Patrimonial** para conservar fechas, responsables, costo y seguimiento.

## 3. Programar una intervención o retirar la unidad

1. Abre **DIVOC Patrimonial → Nueva intervención**.
2. Selecciona unidad, tipo, estado y prioridad. Registra destino de la intervención, proveedor, responsable y observaciones.
3. Elige **Intervención programada** para bloquear solamente el intervalo de ingreso y salida. Usa **Retirar unidad ahora** cuando deba quedar bloqueada hasta liberación manual.
4. Captura las fechas y horas y los choferes de entrega y recogida que solicite el formulario, con sus duraciones estimadas. Confirma el destino seleccionado y revisa conflictos operativos.
5. Captura el costo estimado y pulsa **Registrar intervención**. Comprueba que aparezca en la vista de intervenciones y coordina los viajes afectados.

![Intervención patrimonial: disponibilidad, fechas y costo estimado](recursos/manuales-456/flotilla-intervencion.png)

**Ejemplo:** DEMO-001 irá al taller por una revisión estimada en $1,500. Si puede trabajar antes de entrar, programa el intervalo. Si presenta una falla que impide operar, retírala ahora. El costo estimado no acredita que ya se haya pagado al taller.

## 4. Dar seguimiento y liberar una unidad

1. En **Activas**, abre la intervención. Actualiza estado, avance, fechas estimadas y observaciones conforme al trabajo real.
2. Revisa las vistas **Historial** y **Todas** cuando necesites antecedentes. Da seguimiento a vencidas y listas para liberar.
3. Al concluir, confirma que la unidad esté lista, asigna al chofer que la recoge y revisa costo final, notas y duración de recogida.
4. Usa la acción de liberación de la intervención y verifica el resultado en el historial y la disponibilidad operativa.
5. Si capturas una intervención que ya ocurrió, registra sus fechas reales como realizada; revisa que corresponda a un antecedente y no a un bloqueo actual.

**Resultado esperado:** un trabajo terminado con costo y responsables documentados. La fecha estimada de salida no sustituye la liberación manual de una unidad retirada. Comprueba siempre el estado final y otros compromisos antes de asignarla.

## 5. Registrar gastos de unidad

1. En **DIVOC Patrimonial**, usa **Nuevo gasto**.
2. Selecciona **Unidad**, categoría, **Monto (MXN)** y fecha real del gasto.
3. Escribe una descripción que permita identificar el servicio o motivo y su comprobante.
4. Revisa y pulsa **Registrar gasto**. Comprueba el registro en la lista y el filtro de la unidad.

![Gasto de ejemplo: $100 de estacionamiento asociado a una unidad](recursos/manuales-456/flotilla-gasto.png)

**Ejemplo:** un estacionamiento de $100 se registra una sola vez con su fecha y unidad. Antes de capturar, verifica si el mismo costo ya quedó registrado en otro movimiento. Registrar un gasto no ordena una transferencia ni acredita conciliación bancaria.

## 6. Capturar combustible y comprobar el rendimiento

1. En la unidad abre **Rendimiento y combustible → Registrar carga**, o entra a su bitácora completa.
2. Confirma fecha y hora, **Chofer responsable** y nivel de combustible antes de cargar, expresado en octavos.
3. Captura monto solicitado cuando aplique, **Monto cargado**, **Litros cargados** y **Odómetro actual**. El odómetro anterior lo consulta DIVOC.
4. Revisa kilómetros recorridos, precio por litro y rendimiento calculados. Relaciona los servicios que correspondan y agrega comentario o justificación.
5. Pulsa **Guardar movimiento** y confirma el registro en la bitácora. Si falta el odómetro vigente, completa primero la lectura en **Editar** de la unidad como indica la pantalla.

![Carga de ejemplo: $1,000, 40 litros y recorrido de 400 kilómetros](recursos/manuales-456/flotilla-combustible.png)

**Ejemplo:** lectura anterior 15,000 km y actual 15,400 km: recorrido de 400 km. Con 40 litros y $1,000 cargados, la vista previa muestra 10 km/L y $25/L. Son cálculos sobre las lecturas capturadas; revisa errores de ticket u odómetro antes de guardar.

## 7. Revisar la bitácora y cerrar la jornada

1. Abre **Ver bitácora completa** y filtra por fechas y estado.
2. En **Movimientos**, revisa cargas, choferes, litros, costos y lecturas. Identifica registros con **Requiere revisión**.
3. En **Rendimiento**, consulta las tendencias; en **Evidencias**, revisa el detalle disponible. Usa las exportaciones cuando necesites entregar el periodo a Administración.
4. Si aparece **Sin datos suficientes** en kilómetros operativos o variación, revisa los servicios y datos de origen. No interpretes la ausencia de información como cero consumo o cero desviación.

- Placa y unidad correctas en cada registro.
- Intervenciones activas, responsables y horarios revisados.
- Liberación confirmada antes de volver a asignar una unidad retirada.
- Gastos reales con fecha y descripción, sin duplicación.
- Combustible, litros y odómetro cotejados con evidencia.
- Diferencias y registros incompletos entregados al responsable para revisión.
