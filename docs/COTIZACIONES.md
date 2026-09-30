# Cotizaciones antes de reservar

Acceso: **Cotizaciones**, arriba de Reservaciones en el menú de Operaciones.
Disponible para Administración, Operaciones y Coordinación.

1. Seleccione **Nueva cotización**. Se abre el diseñador completo que antes
   estaba en Nueva Reservación: padrón de pasajeros, cliente, CORP, forma de
   pago, notas internas, calendario y tramos con sus ocupantes, ubicaciones,
   categoría, vehículo, equipaje y espera. **Guardar diseño y cotizar** conserva
   el borrador y abre sus importes. Se puede reabrir el diseño para editarlo.
2. Revise las tarifas CORP, presupuestos foráneos y adicionales en MXN. El cálculo usa
   la misma ecuación financiera de DIVOC, servicio, descuento con motivo e IVA.
   Seleccionar un cliente aplica sus porcentajes contractuales como valores iniciales.
3. Revise vigencia, forma de pago, inclusiones, exclusiones y condiciones.
   **Guardar borrador** conserva la propuesta. **Vista previa** descarga un PDF
   sin publicarla. **Publicar PDF** permite compartir el documento por WhatsApp.
   **Publicar y enviar** envía el correo y el enlace seguro de aceptación.
4. El cliente acepta desde su enlace o el equipo registra la aceptación con
   canal, fecha y evidencia. La aceptación genera los folios RSV una sola vez.
5. Use **Abrir reservación**. El padrón y las asignaciones por tramo ya están
   conservados. Continúe con la asignación de chofer y unidad.

Reservaciones conserva las tarjetas, filtros y administración operativa:
asignación, horarios, estados, cierre, cobro y documentos. La creación del
servicio y la emisión/aceptación de cotizaciones se administran en Cotizaciones.
El acceso antiguo a Nueva Reservación redirige al nuevo diseñador.

La bandeja incluye las propuestas creadas en este apartado, con búsqueda,
estados y paginación. Las cotizaciones anteriores de servicios ya capturados
siguen disponibles desde **Ver cotización del servicio** en su reservación,
que abre sus controles comerciales en Cotizaciones sin alterar documentos históricos.

Los estados son Borrador, Publicada, Enviada, Aceptada, Vencida y Rechazada.
Una descarga de PDF no certifica entrega por WhatsApp: conserva estado Publicada.
Un rechazo requiere motivo. Las propuestas cerradas pueden duplicarse para
preparar una nueva negociación.

Al modificar una propuesta publicada, se retira esa versión y se revocan sus
enlaces. Debe publicar nuevamente. Todos los PDFs emitidos permanecen disponibles
en el historial. Las aceptadas conservan su documento e importe; completar el
manifiesto no altera el PDF aceptado. Una cotización vencida requiere actualizar
su vigencia y publicar otra versión.

## Implementación y operación

- Migración aditiva `20260930170000_commercial_quotations`: tres campos en
  itineraries, sin transformar ni eliminar registros existentes.
- Un itinerario comercial guarda el borrador validado y su revisión. Sus tramos
  usan `requestDraft=true`, quedan fuera de reservaciones y disponibilidad,
  no reciben chofer/unidad y no consumen folios RSV hasta aceptación.
- Guardado, rechazo y conversión son transaccionales. Revisión y aislamiento
  serializable protegen contra edición o aceptación simultáneas.
- La aceptación digital/manual reutiliza ServiceQuote, sus PDFs inmutables,
  cálculo, envío y auditoría. Los nuevos endpoints validan entradas con Zod.
- El cálculo preliminar no emite eventos de mutación. Guardados/aceptaciones
  invalidan las consultas de cotizaciones, itinerarios y reservaciones.
- Los nombres y asignaciones del diseñador se guardan en el manifiesto del
  itinerario; no se crean pasajeros ficticios en el directorio. Las propuestas
  anteriores que solo tienen cantidades siguen exigiendo completar su manifiesto.
- El diseño completo se conserva en commercialDraft.serviceDesign, sin una
  migración adicional. Las ediciones financieras actualizan la misma revisión
  y retiran versiones publicadas anteriores. Los identificadores estables de
  tramo conservan los presupuestos foráneos al reordenar el calendario.

## Validación

Pruebas HTTP de autenticación, roles y payloads; integración PostgreSQL aislada
con borrador, PDF, versiones, rechazo, vencimiento, descuento, doble aceptación,
enlace seguro, tramos retirados y manifiesto. Navegador a 390 y 1440 px con API
local real: crear, guardar, descargar PDF, publicar y aceptar. Sin correos ni
registros de prueba en producción.

Para revertir, consulte el registro del release. Una API anterior al diseñador
completo requiere compatibilidad con el nuevo JSON antes de restaurarla.
No restaure la base ni borre las cotizaciones como mecanismo de reversión.
