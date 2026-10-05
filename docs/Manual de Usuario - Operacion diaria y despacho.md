# Manual de Usuario - Operación diaria y despacho

Para operadores y coordinación. Sigue un servicio desde la revisión de la jornada hasta su entrega al cierre administrativo. Edición: 5 de octubre de 2026.

**Antes de empezar:** entra a OPS con tu usuario, confirma la fecha de trabajo y verifica que tengas acceso a Centro de Control, Operaciones y Reservaciones. Las acciones disponibles dependen de tus permisos y del estado del servicio.

**Ejemplo práctico:** Ana Ejemplo viaja del Hotel de ejemplo al Aeropuerto CJS el 5 de octubre a las 10:00, hora de Ciudad Juárez. El folio es RSV-EJEMPLO-01. Se propone asignar a Carlos Ejemplo y la unidad DEMO-001. Todas las capturas usan datos ficticios sobre la interfaz real.

## 1. Revisa la jornada y decide qué atender primero

1. Abre **Centro de Control** desde el menú lateral. Comprueba el día seleccionado y la hora de actualización.
2. Revisa **Estado de la operación**, **Bandeja operativa** y los servicios del día. Atiende primero los viajes próximos sin asignación, las confirmaciones pendientes y las alertas urgentes.
3. Abre el folio para consultar el tramo exacto. Compara pasajero, origen, destino, horario y forma de pago.
4. Usa **Actualizar Centro de Control** si necesitas renovar la información. Si la actualización falla, recupera la lectura antes de tomar decisiones con esos datos.

**Resultado esperado:** sabes qué servicio requiere atención y por qué. Dashboard sirve como resumen general; Centro de Control concentra el seguimiento de la jornada.

![Centro de Control con un servicio de ejemplo pendiente de asignar.](recursos/manuales-operativos/operacion-centro.png)

**En el ejemplo:** identifica RSV-EJEMPLO-01 en la mañana. La alerta indica que todavía necesita chofer y unidad; no significa que el viaje ya haya iniciado.

## 2. Comprueba disponibilidad en la agenda

1. Abre **Operaciones** y selecciona la vista **Gantt**. Confirma el mismo día que estás revisando.
2. Busca al conductor, la unidad o el folio. Ajusta la escala y desplaza el cronograma para ver los horarios cercanos.
3. Revisa traslapes, servicios sin asignar y bloqueos. Abre una barra para consultar el detalle antes de decidir.
4. Contrasta la disponibilidad con el origen, destino y tiempo necesario entre servicios. Un fin estimado en la agenda no acredita la hora real de terminación.

**Resultado esperado:** identificas una opción de asignación viable. Consultar el Gantt no guarda una asignación ni cambia horarios.

![Gantt de operaciones con conductores de ejemplo y servicios distribuidos por horario.](recursos/manuales-operativos/operacion-gantt.png)

**En el ejemplo:** localiza a Carlos Ejemplo. Las barras que se superponen requieren revisión; no asignes la misma capacidad a dos servicios simultáneos por confiar sólo en que aparece en un selector.

## 3. Asigna chofer y unidad

1. En **Reservaciones**, abre el folio y entra a **Detalles y acciones**.
2. Comprueba número de pasajeros, equipaje y requerimientos del vehículo. Pulsa **Asignar** cuando el estado y tus permisos lo permitan.
3. Selecciona **Chofer disponible** y **Unidad disponible**. Ambos campos deben estar completos.
4. Pulsa **Confirmar asignación**. Espera la respuesta y revisa cualquier advertencia.
5. Confirma que el detalle muestre el conductor y la unidad elegidos. Si falla, revisa el estado actual antes de repetir.

**Resultado esperado:** el tramo queda asignado a Carlos Ejemplo y DEMO-001. La selección en el formulario todavía no es una asignación guardada.

![Formulario de asignación con Carlos Ejemplo y la unidad DEMO-001 seleccionados antes de confirmar.](recursos/manuales-operativos/operacion-asignacion.png)

**Si necesitas cambiarlo:** usa **Reasignar** sólo si está disponible, revisa nuevamente la agenda y avisa a las personas afectadas. Una operación avanzada puede impedir la reasignación.

## 4. Comprueba que el conductor confirmó

1. Revisa la confirmación del conductor en el seguimiento de la jornada. Tener chofer asignado y tener su confirmación son situaciones distintas.
2. Pide al conductor que revise el servicio en su portal y pulse **Confirmar viaje**.
3. Actualiza la lectura y comprueba que la confirmación haya quedado registrada.
4. Si no confirma o detecta datos incorrectos, resuelve con él antes de dar por atendida la salida.

**Resultado esperado:** el conductor conoce el pasajero, la ruta, el horario y la unidad. Su confirmación no acredita que el cliente haya pagado ni sustituye la aceptación comercial.

![Portal del conductor con el detalle del servicio y la acción Confirmar viaje.](recursos/manuales-operativos/conductor-confirmar.png)

## 5. Sigue la ejecución, las esperas y las incidencias

1. Consulta el estado operativo del servicio. El conductor registra los avances conforme ocurren: camino al punto, llegada, pasajero a bordo, tránsito y finalización.
2. Revisa los cambios de estado y la **Bitácora** del tramo cuando necesites comprobar lo ocurrido. Distingue horarios programados de evidencias reales.
3. Si hay una parada o espera durante el recorrido, pide que el conductor registre el concepto y use el flujo de Waiting Time; no reemplaces el hecho con una estimación verbal.
4. Para dar seguimiento a un pendiente de coordinación, usa **Agregar alerta operativa** en la Bandeja operativa, cuando corresponda. Identifica el folio y describe qué necesita atención.
5. Resuelve una alerta manual sólo después de comprobar la solución. Las alertas automáticas dependen de su condición de origen.

**Resultado esperado:** el estado visible coincide con lo sucedido y los pendientes tienen contexto suficiente para atenderlos. Registrar una alerta no modifica por sí mismo el viaje ni sus importes.

![El conductor describe el motivo antes de iniciar una espera durante el recorrido.](recursos/manuales-operativos/conductor-espera.png)

**En el ejemplo:** Ana solicita una parada. Carlos escribe el motivo y registra la espera. Coordinación revisa la evidencia; el impacto económico se comprueba en el flujo financiero.

## 6. Entrega el servicio al cierre administrativo

1. Al terminar, verifica el estado final del tramo y la evidencia de inicio y fin real disponible.
2. Revisa qué pasó con los demás tramos, las paradas y los pasajeros. No interpretes una terminación anticipada como si se hubiera realizado todo el itinerario.
3. Abre la **Cuenta** desde los accesos disponibles para revisar los cierres y documentos con el responsable administrativo.
4. Usa el manual **Flujo del dinero** para cierre financiero, cobro directo, anticipos, notas, facturas y saldos. No vuelvas a registrar un cobro que ya confirmó el conductor.

**Resultado esperado:** operación entrega hechos y pendientes comprobables. Un viaje completado puede conservar trabajo administrativo pendiente; un cierre financiero tampoco equivale por sí mismo a un pago recibido.

## 7. Recupera errores y entrega el turno

| Situación | Qué hacer |
| --- | --- |
| No aparece el viaje | Verifica fecha, filtros y folio; actualiza antes de crear otro registro. |
| Chofer o unidad no disponibles | Revisa estado, bloqueos y agenda. No uses otra identidad para evadir el bloqueo. |
| La asignación muestra advertencias | Léelas, contrasta la disponibilidad y corrige el conflicto antes de continuar. |
| Sin conexión o datos desactualizados | Recupera la conexión y usa Actualizar o Reintentar. Confirma el estado guardado. |
| El botón esperado no aparece | Revisa estado y permisos; escala al responsable si no corresponde a la operación real. |
| Terminación, cancelación o cobro dudosos | Revisa Bitácora y Cuenta con el responsable antes de repetir una acción. |

**Antes de entregar turno:**

- Día y folios revisados.
- Viajes próximos con asignación y confirmación comprobadas.
- Incidencias comunicadas y pendientes identificados por folio.
- Esperas y cambios respaldados con evidencia.
- Servicios terminados entregados al responsable del cierre.
- Cobros conocidos informados sin duplicarlos.

Continúa con [Trabajo del conductor](https://ops.cdivoc.com/manuales/trabajo-del-conductor.v1.html) y [Flujo del dinero](https://ops.cdivoc.com/manuales/flujo-del-dinero.v1.html).
