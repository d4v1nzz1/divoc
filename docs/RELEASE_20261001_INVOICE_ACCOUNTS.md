# INVOICE — administración central de cuentas

Release de aplicación: `29eb9077e22dad6844bf3afd21cd1b64edad8c56`.
Tag: `release-20261001-invoice-accounts`.
Base productiva: `c0c66ea54b0f9392b7657aae23cacd4e466b3653`.
Rama: `feat/invoice-accounts-20261001`.
Worktree: `C:/Users/dangu/AppData/Local/Temp/divoc-service-invoice-20261001`.

## Resultado

Menú INVOICE en OPS: `/invoice`. Abre un modal con las cuentas de servicios
aceptados, búsqueda y paginación. Las tarjetas de Cotizaciones y Reservaciones
abren directamente la misma cuenta y el mismo modal.

Pestañas: Tramos y cierre, Notas, Facturas y pagos, Anticipos e Historial. Se
reutilizan los editores y servicios existentes. La creación de una factura desde
la cuenta limita sus conceptos al servicio abierto. ADMIN y OPS conservan acceso
fiscal; COORDINADOR conserva cierre, notas y anticipos según sus permisos actuales.

El resumen incorpora abonos de facturas pertenecientes a una sola cuenta sin
distribuirlos artificialmente por tramo. Las facturas compartidas con abonos
parciales se señalan y no reducen varios saldos con el mismo dinero; al liquidar
el documento sí se reconoce la parte de cada cuenta. Anticipos cancelados y su
saldo sin aplicar permanecen visibles. No cambia el libro de pagos.

Reglas completas y limitaciones: [SERVICE_INVOICE.md](SERVICE_INVOICE.md).

## Validación local

- 909 pruebas de regresión API aprobadas; 97 escenarios DB omitidos en la suite
  general por requerir habilitación/base específica.
- 11 escenarios PostgreSQL aprobados en `divoc_invoice_test`: cortes, WT,
  concurrencia, reversión, idempotencia, anticipos, búsqueda de cuentas,
  facturas y abonos parciales/compartidos sin doble conteo.
- Compilación de shared-types, API y OPS aprobada. Se conserva el aviso existente
  de tamaño de chunks de OPS.
- Navegador real: ADMIN/OPS/COORDINADOR a 1440 y 390 px. Búsqueda, filtros, notas,
  factura limitada al servicio, pago, anticipo, historial y bloqueo de cierre
  durante un pago; un solo modal. API/sockets interceptados.
- Regresión de tarjetas de Cotizaciones y Reservaciones: tres roles y dos tamaños,
  escritura continua del motivo, foco, Escape anidado, confirmación de cobro
  directo, rechazo 409, cierre anticipado y actualización sin desmontar el modal.

## Despliegue

Activado el **1 de octubre de 2026 a las 23:39:38 UTC** en
https://ops.cdivoc.com/invoice.
Solo API/OPS; no migraciones. Script con verificación de base y bundle, bloqueo,
imágenes previas conservadas, backup, comprobaciones de salud y rollback automático
si falla la activación. Los siete contenedores ajenos conservaron imagen e inicio.

- Cinco portales HTTP 200 y API/BD saludables. Un 502 transitorio durante el
  reinicio se resolvió antes de finalizar la activación.
- Consultas autenticadas reales: ADMIN/OPS/COORDINADOR 200, DRIVER 403,
  anónimo 401. Lista y detalle/vista previa coinciden en importes y saldo;
  coordinador no recibe el listado fiscal.
- Once módulos API/shared-types y los ocho archivos publicados de OPS coinciden
  exactamente con la compilación local por SHA-256.
- Navegador sobre los assets publicados: seis combinaciones rol/tamaño para la
  administración de cuentas y otras seis para el cierre anticipado desde
  Reservaciones. APIs interceptadas para evitar movimientos reales.
  La prueba de pago retiene explícitamente la respuesta simulada mientras verifica
  el bloqueo de cierre, evitando depender de una demora fija del navegador.

Respaldo: `/backups/divoc_20261001_173927.sql.gz`, 9.5 MB, gzip validado.
SHA-256: `6cef21883174fa11a38f2905aa466e333ca1fd02d0e8b77dcf7d75bd341fba23`.
Respaldo local en Hetzner; Restic no está configurado.

Imágenes activas:

- API: `sha256:3ad3927112ca079e188ca92437461a445c97be77252f35c929d33110862d7737`.
- OPS: `sha256:81bbafaeec1bd3199d606218445f18036455fc17b2e0dfb9c03a6bdbef106641`.

Imágenes previas preservadas:

- API: `sha256:81daf11d2466adf81e43459de4a39451a40677a0181aae358cdab33f5f2259af`.
- OPS: `sha256:4a820e947bd11dba333531d5e6e6d68fd9959dc513c620110e93dc21cc340e8f`.

Bundle: `deliverables/invoice-accounts/divoc-release-20261001-invoice-accounts.bundle`.
SHA-256: `735261126a1ae6e07e10f9bfb81ecedb2fe1f5d99cd539651bea25601a7ea157`.
Scripts/logs en servidor: `/home/divoc/accounts-*`.

Para revertir, verificar primero que esta sea la release activa y ejecutar desde
`/opt/divoc`:

```sh
docker compose --env-file .env -f docker-compose.prod.yml \
  -f /home/divoc/accounts-rollback.yml \
  up -d --no-build --no-deps divoc-api divoc-ops
git checkout --detach c0c66ea54b0f9392b7657aae23cacd4e466b3653
```

No restaurar la base de datos para revertir la interfaz/API. Los movimientos
financieros registrados por los usuarios deben conservarse.
