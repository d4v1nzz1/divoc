# B2 — D06: vencimientos de nuevos cierres a crédito

Unidad local sobre `8338620`, rama `feat/service-credit-dates-20261004`.
No desplegada. D06 permanece parcial por las extensiones descritas al final.

## Comportamiento implementado

- Cierre individual (incluido foráneo), cierre INVOICE y participaciones de
  consolidación: días de crédito desde `completedAt`, en Ciudad Juárez. En
  consolidación se usa el fin real de la operación compartida.
- Se suman días civiles, no bloques de 24 horas. La fecha límite se almacena al
  final del día local; se considera vencida a partir del siguiente día.
- N09: realización 3 de octubre + 30 días = 2 de noviembre; captura o emisión
  posteriores no recorren el plazo. Fecha programada no sirve como sustituto.
- Sin evidencia del fin real, un nuevo cierre a crédito se bloquea con mensaje
  de fecha por definir. La vista previa INVOICE muestra el bloqueo. No se crea
  un cierre incompleto ni se inventa una fecha.
- Evento y auditoría del cierre guardan `creditTermsAtClose` con versión
  `service-credit-date.v1`, fecha base, días, zona y vencimiento. INVOICE incluye
  esos datos en la versión de su vista previa para rechazar términos obsoletos.
- Las consultas de conceptos facturables exponen el vencimiento almacenado.
  Facturación propone una fecha sólo cuando todos los cargos seleccionados
  tienen la misma fecha civil; conserva el instante exacto cuando coincide.
  Emisión y cambio de cliente ya no generan emisión + días de crédito.
- Si las fechas difieren, faltan o el operador cambia la propuesta, debe indicar
  fecha y motivo/acuerdo. La auditoría de la factura conserva cada tramo y su
  fecha original. No se promedian fechas ni se modifica la CxC de origen.
- La API exige el motivo, incluso si se omite la interfaz. Corregir una fecha de
  factura existente guarda fecha anterior/nueva y motivo dentro de la misma
  transacción; una escritura concurrente de fecha se rechaza por comparación.
- El calendario OPS interpreta las fechas civiles de Ciudad Juárez, sin cortar
  directamente el día UTC. Reservaciones explica el vencimiento desde el fin real.

## Compatibilidad y límites

Sin migración de datos ni cambios de importes, pagos o aplicaciones. Fechas de
servicios/documentos existentes no se recalculan por lectura, nueva factura,
cambio de días de crédito del cliente o emisión de un borrador. Los campos nuevos
de lectura son opcionales para que el consumidor identifique respuestas antiguas
como fecha por definir. API y OPS deben publicarse juntos: el backend nuevo exige
motivo para excepciones que el frontend anterior no sabe capturar.

Actualización: la [segunda unidad D06](SERVICE_CREDIT_AGREEMENTS.md) implementa
acuerdos previos y evidencia de fin real ausente. Siguen pendientes regularización
y remanentes de anticipos; corregir un fin real existente es otro alcance.

Pendientes identificados al entregar esta primera unidad: captura de una fecha pactada antes del nuevo cierre
ordinario; asistencia de evidencia/corrección para operaciones antiguas sin
`completedAt`; quitar la sugerencia por fecha programada en el formulario de
regularización; revisar el vencimiento del remanente de anticipos (hoy conserva
su tratamiento inmediato al cierre). La carga histórica y la confirmación de
regularización continúan respetando la fecha expresa ingresada. No se interpreta
el texto libre de condiciones de pago como una fecha pactada.

La conciliación entre calendario de tramos y documentos, incluyendo documentos
que agrupan vencimientos distintos, continúa en B5.2. Esta unidad conserva el
detalle en auditoría y en la selección; no agrega un editor de acuerdos ni una
vista permanente de auditoría en el detalle de la factura. No cambia políticas
de propina, comisión ni reconocimiento fiscal.

## Verificación

`pnpm typecheck` final aprobado para los 11 paquetes con tarea en el workspace.

- API general: 947 aprobadas, 120 omitidas (las optativas de base requieren su
  bandera). Después de la protección concurrente: 18 pruebas de facturas,
  13 de fechas y 5 de PostgreSQL aprobadas de nuevo.
- PostgreSQL aislado, puerto 5550: 5 D06 + 13 INVOICE + 6 consolidados + 11
  históricos + 12 regularización + 5 foráneos = 52 aprobadas. Cada suite de
  regresión utiliza una base propia copiada de una plantilla recién migrada.
  La prueba de consolidados fija el reloj sólo al consultar la agenda del
  conductor para evitar depender del día de ejecución.
- OPS: TypeScript/Vite y 15 pruebas existentes aprobadas. Navegador real con
  API sintética: 16 combinaciones, admin/ops, 390/1440 px, fechas iguales,
  distintas, ausentes y excepción; navegador en Asia/Tokyo. Sin errores ni
  desbordamiento; se verifica la solicitud de guardado y el motivo obligatorio.
- `scripts/verify-credit-dates.cjs` y pruebas `service-credit-date*` reproducen
  los casos nuevos. Capturas/JSON locales en `.logs/credit-browser/`.
- Docker builder final aprobado; 95 pruebas acotadas aprobadas dentro de la
  imagen y ocho archivos de implementación idénticos por SHA-256 al checkout.
  Imagen `divoc-credit-dates:verify-20261004`, ID
  `sha256:fe4d4834592e4b1a2038875eecdfeef1792b1b3bdc70cd07a5caaa75e56e1931`.
  Lint sin scripts no se cuenta como validación. Permanecen pendientes el ensayo
  de stack completo, revisión independiente, operador y release concreto.

Rollback: conservar los vencimientos guardados; no recalcularlos con código
anterior. Mantener lectores de `quoted-total.v1` y `ordinary-quote.v2` de las
entregas anteriores. Ningún comando de esta unidad migra fechas históricas.
