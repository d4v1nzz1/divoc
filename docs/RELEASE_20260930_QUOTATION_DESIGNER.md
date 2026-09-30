# Diseñador de servicios en Cotizaciones

Publicado en Hetzner el 30 de septiembre de 2026, 17:51:43 UTC.

- Producción: https://ops.cdivoc.com/cotizaciones
- Diseñador: https://ops.cdivoc.com/cotizaciones/nueva
- Commit de aplicación: `98bbaf143ec2e30e952e6b80efd73868a55ba1c0`
- Tag: `release-20260930-quotation-designer`
- Base anterior: `dec1b4c70e54d344942ac9810fa9fd41a2a3a26b`
- Rama local: `feat/quotation-designer-20260930`
- Worktree: `C:/Users/dangu/AppData/Local/Temp/divoc-quotations-20260930`.
  El checkout principal tenía cambios ajenos y se preservó.
- Bundle incremental SHA-256:
  `649607a31a0c2c8c60fa2d62ba4afad1a436b66b8e1611fbf531ccdd8b70daf8`

## Resultado

El diseñador original se trasladó de Nueva Reservación a Nueva cotización:
padrón y búsqueda de pasajeros, asignaciones por tramo, clientes, tarifas CORP,
calendario, categorías, ubicaciones, equipaje, espera, notas y formas de pago.
Se pueden guardar y reabrir diseños completos. Los presupuestos foráneos
conservan su tramo incluso al cambiar el orden.

Cotizaciones administra importes, documentos, versiones, envío y aceptación.
Reservaciones conserva tarjetas y administración operativa, cierres, cobros
y documentos de servicios reservados. Se retiraron sus acciones de creación,
publicación y aceptación comercial. El enlace antiguo de Nueva Reservación
redirige a Cotizaciones; Solicitudes y notificaciones abren el nuevo diseñador.

Las propuestas permanecen fuera de Reservaciones hasta su aceptación.
Al aceptar se conservan manifiesto y tramos, se generan folios RSV una sola
vez y se convierte la solicitud de origen cuando corresponda.
Los itinerarios históricos conservan acceso a sus controles comerciales
mediante Ver cotización del servicio, ahora dentro de Cotizaciones.

No se requirió otra migración. El diseño completo usa el JSON existente.

## Verificación

- Compilación y comprobación TypeScript del monorepo; compilaciones finales
  de API y OPS después de la separación.
- Suite general: 845 pruebas aprobadas; integraciones externas/condicionales
  permanecen deshabilitadas por sus guardas habituales.
- Regresiones focalizadas: reservas, solicitudes, manifiestos, cotizaciones,
  cálculos y eventos; 69 pruebas aprobadas.
- Revisión final: 70 pruebas aprobadas, incluidas 13 integraciones PostgreSQL
  en la base local dedicada `divoc_quotations_test`.
- Chrome a 1440 y 390 px: diseñador original, pasajeros nominales, calendario,
  foráneo, edición, PDF, aceptación y administración de la reservación.
- Itinerario histórico: apertura y modificación de estructura financiera
  desde Cotizaciones.
- Repetición del recorrido de navegador con los archivos realmente publicados;
  todas las llamadas API de esa prueba se redirigieron a la base local.
- Ocho archivos HTML/JS/CSS publicados coinciden por SHA-256 con la compilación
  validada localmente.
- API de producción: lectura autenticada, estados, denegación anónima,
  rechazo de identificadores inválidos, lectura de itinerario histórico y
  salud de PostgreSQL. Cero escrituras de negocio en estas comprobaciones.
- Portales públicos operativos y sin errores de nivel error/fatal observados
  en el log de API después de activar.

## Operación

Respaldo previo: `/backups/divoc_20260930_114924.sql.gz`, 8.5 MB,
checksum verificado. El respaldo es local; Restic no está configurado.

Solo se recrearon API y OPS. Los otros siete contenedores conservaron sus
imágenes y fechas de inicio.

- API: `sha256:6b3e80b78030890bc67fa1f457a81103429b1ab0453d042ada2f20bb3dc72636`
- OPS: `sha256:bab6a65c2337686a618a40aa331a57799e87087e0f902a13cfb29cf8752e4340`

En Hetzner quedan logs, inventario antes/después y override de reversión:
`/home/divoc/quotation-designer-*`.

Después de capturar diseños completos, no se debe restaurar la API anterior
sin adaptar su validador al nuevo JSON: el esquema anterior era estricto y no
reconoce serviceDesign. Priorizar corrección hacia adelante; no restaurar la
base ni eliminar propuestas como mecanismo de reversión.
