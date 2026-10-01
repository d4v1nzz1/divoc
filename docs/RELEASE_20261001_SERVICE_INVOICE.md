# INVOICE — desplegado en Hetzner

Publicado el **1 de octubre de 2026 a las 23:13:23 UTC**.

- Producción: https://ops.cdivoc.com
- Commit de aplicación: `c0c66ea54b0f9392b7657aae23cacd4e466b3653`.
- Tag: `release-20261001-service-invoice`.
- Base productiva: `73a4dc565619d3605f54250ef7494c6cce54e77f`.
- Rama: `feat/service-invoice-20261001`.
- Worktree: `C:/Users/dangu/AppData/Local/Temp/divoc-service-invoice-20261001`.

## Resultado

La tarjeta INVOICE aparece tras la aceptación, en Cotizaciones y en Reservaciones
→ Cierre y documentos. Su modal muestra la cuenta por tramo y permite cortes
parciales o terminar anticipadamente: cierra lo ejecutado con sus esperas y
cancela solamente los tramos posteriores sin inicio. Conserva cotización,
folios, cierres previos, documentos y trazabilidad.

Reglas completas, cobro directo, anticipos, descuentos globales y consolidaciones:
[SERVICE_INVOICE.md](SERVICE_INVOICE.md).

Se publicaron únicamente API y OPS. Sin migraciones. Los otros siete contenedores
conservaron imagen y fecha de inicio, comprobadas antes y después.

## Validación

- 895 pruebas de regresión API aprobadas; 7 pruebas nuevas de permisos y
  validación; 9 pruebas nuevas con PostgreSQL local aislado.
- Nueva suite verifica tramos 1–3 + WT, cancelación 4–6, cotización inalterada,
  corte parcial, cierres previos, dos confirmaciones simultáneas, rollback ante
  fallo financiero, anticipos, cotización con descuento global y vista obsoleta.
- Typecheck de todos los paquetes y builds API/OPS aprobados. La tarea lint
  existe en la raíz, pero los paquetes no declaran scripts lint.
- Interfaz real: tres roles, 1440/390 px, desde Cotizaciones y Reservaciones.
  Revisión, escritura continua, confirmación de cobro directo, conflicto, cierre
  y refresco sin perder el modal. Escape conserva el modal/drawer inferior.
- Regresión del modal compartido: cuatro recorridos de foco/teclado en
  desarrollo y producción aprobados.
- Ocho archivos OPS publicados coinciden por SHA-256 con el build local.
  Seis módulos JavaScript de API/shared coinciden normalizando CRLF/LF.
- API real: vista previa autenticada 200 para ADMIN, OPS y COORDINADOR; DRIVER
  rechazado con 403; preview y cierre anónimos rechazados con 401.
  Tokens efímeros creados y usados dentro del contenedor, sin exportarlos.
- API y PostgreSQL saludables; cinco portales HTTP 200; API/OPS sin reinicios.
- Las pruebas de interfaz interceptan API y sockets. Las consultas reales
  fueron de lectura: no se crearon cierres ni cancelaciones de prueba en producción.

## Respaldo y reversión

Respaldo: `/backups/divoc_20261001_171315.sql.gz`, 9.4 MB.
Gzip validado; SHA-256:
`d3d236c0a118c543294f5314ca4ab73ea02f544686f0d04d2c24dfb0d85212db`.
El respaldo permanece en Hetzner; Restic sigue sin configurarse.

Imágenes activas:

- API: `sha256:81daf11d2466adf81e43459de4a39451a40677a0181aae358cdab33f5f2259af`.
- OPS: `sha256:4a820e947bd11dba333531d5e6e6d68fd9959dc513c620110e93dc21cc340e8f`.

Imágenes anteriores conservadas:

- API: `sha256:6be2bd292d0fdd07497e14fbebb08290760681ce9ac21376fb9d91dfc02c0f6b`.
- OPS: `sha256:22dc5d04a2269da93b15fc0432f869fc34a80583a09bd8bd7fa7da39ca642b0f`.

Desde `/opt/divoc`, después de verificar que esta sigue siendo la release activa:

```sh
docker compose --env-file .env -f docker-compose.prod.yml \
  -f /home/divoc/invoice-rollback.yml \
  up -d --no-build --no-deps divoc-api divoc-ops
```

No restaurar la base de datos para revertir la interfaz/API: los cierres
registrados usan las entidades existentes y deben conservarse.

Hubo dos respuestas 502 transitorias al recrear API, resueltas por la comprobación
de salud antes de finalizar la activación.

Scripts, logs, inventarios y fecha de activación: `/home/divoc/invoice-*`.
Bundle: `deliverables/service-invoice/divoc-release-20261001-service-invoice.bundle`.
SHA-256: `b88cd977129fc95e3ea516297aa9ab5ae70513b453245262428142a8f8da39cb`.
