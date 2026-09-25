# Registro extemporáneo de tramos y servicios

Fecha: 2026-09-24. Propuesta revisada conforme a la aclaración del usuario. Solo diseño.

## Alcance confirmado

Son servicios ya realizados que nunca tuvieron registro en el sistema, bajo cualquiera de estas modalidades: CxC, cobro directo, cortesía, pagado previamente al 50% y pagado previamente al 100%.

Esta versión sustituye el alcance anterior. Se retiran búsqueda de duplicados históricos, regularización de reservaciones existentes, recuperación de cancelados/fusionados y conciliación con movimientos manuales previos. No forman parte del caso descrito.

La protección contra doble envío sigue siendo necesaria para que una captura nueva no se guarde dos veces por doble clic, timeout o procesamiento concurrente del mismo comando.

## Función propuesta

Acción **Registrar servicio extemporáneo**, en Reservaciones, para crear un servicio con uno o varios tramos realizados.

Reutilizar Itinerary, Reservation, Service, cargos/asignaciones por pasajero, Payment y PaymentApplication. Registrar procedencia extemporánea y estado operativo completed. No crear otro catálogo de servicios ni otra cartera o contabilidad histórica.

Flujo:

1. Capturar cliente/pasajeros, ruta, fechas históricas, conductor y unidad que participaron, reutilizando los catálogos existentes.
2. Capturar condiciones e importes reales por tramo y modalidad de pago.
3. Capturar recepciones reales: importe, fecha, medio y referencia; distinguir pago previo y liquidación posterior.
4. Indicar documentación pendiente o incorporar comprobante externo si existe.
5. Revisar ejecución, importes, pagos, saldo y fechas; confirmar el alta atómica.
6. Continuar cobro/documentación pendientes desde los módulos actuales.

Registrar motivo de captura tardía, autor y fecha de alta actual. Permitir evidencia y observaciones, sin introducir aprobación adicional o archivo obligatorio universal por defecto.

## Matriz de las cinco modalidades

| Modalidad | Registro | Resultado |
|---|---|---|
| CxC | Importe real, responsable, condiciones y vencimiento pactado; pagos posteriores solo si ocurrieron. | Saldo total o remanente; ningún pago automático. |
| Cobro directo | Cierre y cobro ocurrido con importe, fecha y medio reales. | Liquidado si cubre el cierre, sin volver a cobrar. |
| Cortesía | Ejecución y cierre conforme a la regla de negocio; cortesía íntegra con importe exigible cero. | Cuenta operativamente; ingreso, deuda y caja cero para cortesía íntegra. |
| Pagado previamente al 50% | Base histórica pactada, recepción previa real y liquidación restante si también ocurrió. | Saldo real según cierre menos aplicaciones; no asumir que todavía debe el otro 50%. |
| Pagado previamente al 100% | Base pactada, recepción previa real y diferencias por adicionales/devoluciones si existen. | Sin saldo si cubre el cierre; diferencias visibles cuando cambió el importe final. |

El porcentaje identifica el acuerdo previo. No sustituye el importe recibido ni describe por sí solo el saldo actual. Contrastarlo con la base histórica acordada, no recalcular pagos a partir de tarifa vigente o cierre final con adicionales.

Ejemplo: base y cierre de $2,000, prepago 50% de $1,000. Si no hubo liquidación quedan $1,000 pendientes. Si se recibió el resto, conservar ambas recepciones y saldo cero. Prepago 100% por $2,000 deja saldo cero sin generar un segundo cobro al cerrar.

El código actual admite importe editable en cortesía. Confirmar el comportamiento de esa variante sin cambiar silenciosamente la regla existente. Cortesía íntegra no necesita pago de cero ni ingreso equivalente al precio de lista; sus costos, cuando se conocen, conservan su tratamiento propio.

Excedentes/devoluciones deben quedar explícitos y tratarse con movimientos admitidos por el ledger, sin descartarlos ni presentar falsa conciliación.

## Fechas y reportes

Separar programación original si se conoce, ejecución/finalización real, fecha de cada recepción, fecha documental, cierre financiero en sistema y captura/auditoría actual. No retrofechar createdAt.

Usar America/Ciudad_Juarez, zona ya definida por negocio. No fabricar GPS, confirmación del conductor, horas exactas o espera. Si solo se conoce el día, definir precisión explícita y adaptar consumidores; hasta soportarlo, conservar borrador con faltante visible. No usar horas ficticias para puntualidad/duración.

| Vista | Fecha / regla |
|---|---|
| Servicios realizados | Ejecución, incluyendo cortesías. |
| Ingresos por servicio | Período operativo definido y cierre confirmado; separar base, recargos, propinas e impuestos. |
| Caja | Cada recepción en su fecha real; aplicaciones no son nuevas entradas. |
| Cartera | Saldo pendiente y vencimiento pactado; no reiniciar antigüedad desde captura. |
| Auditoría de altas | Captura actual y procedencia extemporánea. |
| Documentación | Fecha y estado del documento real. |

Anticipo en julio, viaje en agosto, liquidación en septiembre y captura en octubre: ejecución en agosto; caja en julio/septiembre; alta en octubre.

Los reportes recalculados incorporan los hechos históricos. Mostrar fecha de generación y procedencia para explicar diferencias; las exportaciones anteriores conservan su contenido. No prometer reconstrucción de cortes antiguos con un simple filtro de createdAt.

El módulo contable actual no tiene cierre de períodos. No convertir un subsistema de cierres en prerrequisito ni simular que existe. Esta función conserva fechas y evidencia para tratamiento contable/fiscal; no modifica declaraciones ni toma decisiones fiscales automáticamente.

Si falta un importe indispensable, conservar borrador. Si se admite publicar ejecución sin cierre, mostrar pendiente de valoración y cobertura económica incompleta. Nunca sustituir desconocido por cero.

## Adaptaciones técnicas necesarias

La revisión corresponde al árbol local, que contiene cambios previos de cobro directo; integrar con la versión finalmente liberada.

| Código actual | Adaptación |
|---|---|
| operational-flow.service.ts usa fecha actual y sincroniza recursos al completar. | Crear directamente nuevos tramos completed con fecha histórica, sin ejecutar transiciones en vivo. |
| reservations.service.ts, completeReservation, marca direct pagado hoy. | Contexto histórico con pagos explícitos; no usar ese wrapper sin adaptación. |
| financial-close.service.ts crea cierre, cargos, pago directo y aplica anticipos. | Extraer/reutilizar helpers transaccionales, separando recepción de dinero de cálculo/cierre. |
| advance-payments.service.ts puede usar closedAt como vencimiento residual. | Incorporar pagos reales y vencimiento histórico explícito. |
| Anticipos dependen de PaymentRequest. | Crear soporte interno del acuerdo histórico, identificado como captura extemporánea; no enviar nueva solicitud ni exigir salida operativa ficticia. |
| Payment.serviceId es único; pagos ordinarios a factura exigen documento emitido. | Asegurar liquidación residual de prepago 50% sin CFDI mediante aplicaciones y vínculo inequívoco al servicio; no inventar factura ni clasificar remanente como anticipo. |
| Motor financiero usa reglas actuales. | Recibir condiciones históricas explícitas y snapshot validado; no sumar otra vez impuestos a un importe final. |
| reports.service.ts filtra scheduledAt; accounting.service.ts usa completedAt para ingreso por servicio. | Definir ejes temporales y alinear vistas/exportaciones sin cambiar silenciosamente la semántica de agenda. |
| Agregados reconocen tipos/vínculos concretos de Payment. | Revisar caja, cartera, portales y documentos para reconocer recepciones y evitar contar dos veces sus aplicaciones. |

Las cinco modalidades son parte de la primera entrega completa, incluido prepago 50% con saldo pendiente y con saldo ya liquidado.

Un servicio de aplicación nuevo coordina helpers existentes. No encadenar endpoints de alta, asignación, salida, finalización y cobro para simular una operación pasada.

## Modelo, integridad y efectos

Cambios mínimos propuestos:

- registrationMode: regular | historical, motivo y evidencia referenciada; reutilizar createdAt/createdById.
- Fechas/precisión y snapshot de condiciones/atribución históricas relevantes, incluido centro de costos cuando aplique.
- Evento historical_registered con actor y hora actual.
- Registro de comando con clave idempotente única, hash de contenido y resultado/IDs.
- Borrador persistente solo si se necesita, sin otra fuente de servicios o saldos para reportes.

API orientativa: POST /api/historical-services/preview y POST /api/historical-services. Preview sin efectos de negocio; confirmación revalida permisos/datos y crea estructura, cierre cuando proceda, cargos, pagos/aplicaciones y auditoría en una transacción.

Misma clave/mismo contenido devuelve el resultado original; clave repetida con contenido distinto genera conflicto. Esta protección corresponde al mismo comando, no identifica dos capturas independientes con claves distintas. No construir detección histórica de coincidencias para este alcance.

Mantener Service único por tramo y secuencias/relaciones válidas. Usar Decimal: suma de cargos igual al cierre; aplicaciones no exceden dinero recibido ni cargo a cubrir. Derivar saldos del ledger.

Reutilizar participantes de catálogos; admitir recursos hoy inactivos que participaron sin reactivarlos. No modificar disponibilidad actual, odómetro vigente, asignaciones futuras, GPS ni timers. No generar avisos de salida/llegada, confirmaciones ficticias o solicitudes de anticipo nuevas.

Para Todo al Final, un cobro se distribuye por aplicaciones entre tramos; no repetir el importe por tramo. Incorporar un pago no equivale a emitir CFDI. Correcciones posteriores deben conservar historia y proteger documentos emitidos.

## Permisos y rendimiento

Aplicar permisos existentes de admin/ops según atribuciones financieras, en API y UI. No introducir doble aprobación obligatoria por ser extemporáneo.

Catálogos paginados, validaciones en lote y consultas selectivas. Transacciones cortas; PDF, archivos, geocodificación y servicios externos fuera de locks. Folios con mecanismo actual y límite de tramos por alta validado con carga.

Invalidar vistas de entidades/períodos tras commit. Trabajos diferidos importantes con salida durable y reintentos idempotentes. Fallar el websocket no debe perder el alta. Importación masiva opcional según volumen, usando el mismo comando.

## Implementación

1. Definir contrato de cinco modalidades, base histórica, fechas, pagos y cortesía.
2. Migración aditiva, procedencia, idempotencia y núcleo transaccional de alta/cierre/pagos.
3. Interfaz con captura por tramos, pagos condicionales, resumen y confirmación.
4. Integración de ejecución, ingresos, caja, saldo, exportaciones y documentación.
5. Piloto de las cinco modalidades, varios tramos y concurrencia; regresión del flujo ordinario.

No considerar terminada la función antes de integrar finanzas/reportes. Despliegue detrás de flag y respaldo con restauración validada. Revertir deshabilitando nuevas altas, conservando hechos incorporados y su tratamiento normal.

## Aceptación y pruebas

1. CxC pendiente: saldo y vencimiento históricos; ninguna entrada de caja.
2. Directo cobrado: recepción histórica y sin otro pago al cerrar.
3. Cortesía íntegra: conteo operativo aumenta; ingreso, saldo y caja cero.
4. Prepago 50% pendiente: recepción aplicada y saldo residual correcto.
5. Prepago 50% liquidado: ambas recepciones/fechas y saldo cero.
6. Prepago 100%: recepción aplicada una vez y sin otro cobro.
7. Adicionales: preservar base acordada, cierre y saldo real.
8. Pagos/viaje/captura en distintos meses: cada reporte usa su fecha.
9. Varios tramos/pasajeros: cobro conjunto y totales no multiplicados.
10. Doble clic, clave concurrente y timeout después de commit: mismos IDs, una sola alta.
11. Fallo intermedio de cargo/pago/auditoría: rollback completo.
12. Recursos ocupados/inactivos/mantenimiento: estado presente intacto.
13. Prepago liquidado sin CFDI: pago preservado y documento pendiente, sin factura ficticia.
14. Condiciones históricas: snapshot correcto, sin recargos actuales silenciosos.
15. Reportes y exportaciones coinciden; joins no multiplican importes.
16. Regresión: asignación, cierre, directo, Todo al Final y anticipos ordinarios.

Pruebas previstas: reglas/cálculo, integración PostgreSQL para concurrencia/rollback y recorrido UI. Esta entrega solo modifica el plan; no se ejecutaron pruebas de aplicación.

Detalles a cerrar en implementación: precisión mínima de fecha/hora; evidencia según política existente; condiciones históricas representables; cortesía editable; vínculo de liquidación residual sin factura; atribución de multidía. Ninguno reintroduce búsquedas de registros previos ni conciliación ajena al alcance confirmado.
