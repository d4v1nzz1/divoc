# Cotizaciones antes de reservar

Acceso: **Cotizaciones**, arriba de Reservaciones en el menú de Operaciones.
Disponible para Administración, Operaciones y Coordinación.

1. Seleccione **Nueva cotización**. Capture cliente registrado o prospecto,
   contacto, ruta, horario de Ciudad Juárez, cantidad de pasajeros y categoría
   de unidad. Puede incluir varios tramos; los nombres se completan después.
2. Capture la tarifa base por tramo y los adicionales en MXN. El cálculo usa
   la misma ecuación financiera de DIVOC, servicio, descuento con motivo e IVA.
   Seleccionar un cliente aplica sus porcentajes contractuales como valores iniciales.
3. Revise vigencia, forma de pago, inclusiones, exclusiones y condiciones.
   **Guardar borrador** conserva la propuesta. **Vista previa** descarga un PDF
   sin publicarla. **Publicar PDF** permite compartir el documento por WhatsApp.
   **Publicar y enviar** envía el correo y el enlace seguro de aceptación.
4. El cliente acepta desde su enlace o el equipo registra la aceptación con
   canal, fecha y evidencia. La aceptación genera los folios RSV una sola vez.
5. Use **Abrir reservación**, complete el manifiesto con la cantidad de pasajeros
   acordada por tramo y continúe con asignación de chofer y unidad.

La bandeja incluye las propuestas creadas en este apartado, con búsqueda,
estados y paginación. Las cotizaciones anteriores de servicios ya capturados
siguen disponibles en sus reservaciones.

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
- No se crean pasajeros ficticios en el directorio. La cantidad cotizada debe
  completarse en el manifiesto antes de asignar la reservación.

## Validación

Pruebas HTTP de autenticación, roles y payloads; integración PostgreSQL aislada
con borrador, PDF, versiones, rechazo, vencimiento, descuento, doble aceptación,
enlace seguro, tramos retirados y manifiesto. Navegador a 390 y 1440 px con API
local real: crear, guardar, descargar PDF, publicar y aceptar. Sin correos ni
registros de prueba en producción.

Para revertir el código, use las imágenes API/OPS previas del release. La
migración es compatible con ellas y debe permanecer aplicada. No restaure
la base ni borre las cotizaciones creadas como mecanismo de reversión.
