# Actualización: consolidación de traslados

## Objetivo y alcance

Atender reservaciones compatibles en un único viaje, conservar sus identidades y distribuir el total autorizado por pasajeros. Para 1 + 3 pasajeros y $2,585.51: $646.38 y $1,939.13. La fusión existente conserva su propósito; esta operación se ofrece como **Consolidar traslados**.

## Implementación

1. Incorporar una operación física CON y participaciones con folio original, PAX, centro de costo, importe y componentes financieros.
2. Validar cliente, manifiestos, paradas, capacidad, recursos y condiciones financieras. Registrar contacto, fecha, medio y referencia de autorización.
3. Presentar el reparto antes de confirmar; comprobar que las condiciones no cambiaron y proteger los reintentos.
4. Mantener una asignación en conductor, agenda y Gantt. Conservar los enlaces individuales del pasajero y sincronizar avance y paradas.
5. Cerrar el viaje mediante una transacción que genere los cargos de las reservaciones originales, sin cargo adicional en CON. Mantener referencias en Notas y Facturación.
6. Contabilizar el viaje una vez en operación y exposición de crédito; mantener los cargos individuales en finanzas.
7. Permitir deshacer antes del inicio, restaurando horarios y solicitando reasignación de recursos.

## Validación y publicación

- Pruebas de reparto, permisos, autorización, concurrencia y reintentos.
- Integración con PostgreSQL: recorrido, cierre, cobro directo, facturación, reportes, crédito y reversión.
- Compilación y tipos del monorepositorio; flujo visual de escritorio y móvil.
- Respaldo de producción, verificación de integridad y ensayo de migraciones sobre una restauración aislada.
- Construcción y publicación de API, Operaciones y Conductores en Hetzner. Comprobaciones autenticadas de lectura y prueba visual con solicitudes simuladas, sin crear reservaciones ficticias en producción.
- Manual de usuario en Markdown, PDF y HTML enlazado desde la herramienta.

## Límites de esta entrega

De 2 a 20 reservaciones y hasta 80 paradas; mismo cliente y condiciones compatibles. Prepago, cobro directo «Todo al Final», foráneos, documentos emitidos y solicitudes de pago pendientes requieren revisión administrativa. El total autorizado queda fijo; no se agregan esperas ni propinas automáticamente. Las correcciones después del inicio se gestionan como incidencia.

## Recuperación

Las migraciones agregan tablas, columnas y protecciones; no reescriben importes históricos. Se conservan las imágenes previas. Una vez que existan consolidaciones, volver a lectores anteriores podría duplicar la representación del viaje: se debe mantener soporte al nuevo modelo y aplicar una corrección. No restaurar un respaldo sobre datos productivos nuevos.
