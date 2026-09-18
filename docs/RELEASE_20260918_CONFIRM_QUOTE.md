# Confirmación operativa con aceptación de cotización

Release: `release-20260918-confirm-quote`.

Desplegado y verificado en Hetzner el 2026-09-18 a las 14:52 UTC (08:52 America/Denver).

Confirmar reservación desde ADMIN/OPS acepta la cotización mediante el mismo servicio transaccional que la aceptación del cliente. Si no existe una cotización, primero publica la estructura financiera guardada. La aceptación congela el PDF y la forma de pago, registra al actor, confirma los tramos pendientes y habilita el cobro del conductor. Una cotización vencida, cancelada o modificada conserva las validaciones de aceptación existentes; una publicación fallida no confirma la reserva.

El diálogo de OPS explica el efecto comercial. Repetir la confirmación de un servicio ya aceptado es idempotente. Los servicios históricos confirmados sin cotización pueden completar el proceso conservando su avance operativo.

Caso de producción inspeccionado: `RSV-202609-000248`, itinerario `0cc3a147-8613-49c5-845a-736ae0fb85a9`. Tenía estado `in_progress` / `finishing`, confirmación operativa del 2026-09-18 a las 14:10:55 UTC, presupuesto de tramo de 450 MXN, método `card_zettle`, estructura financiera guardada y cero cotizaciones. No se registra ni simula ningún pago al corregir la aceptación.

Validación local:

- Instalación con lockfile congelado, typecheck integral, build integral y `git diff --check` aprobados.
- 623 pruebas aprobadas, 11 pruebas opcionales de base de datos omitidas por configuración.
- `scripts/verify-reservation-confirmation.ts` pasó contra PostgreSQL local con servicios y documentos reales: publicación automática, aceptación de publicación existente, reparación de reserva iniciada, idempotencia, lectura del cobro por DRIVER y rechazo por falta de forma de pago. Limpia exclusivamente sus propios datos de prueba.
- No requiere migraciones ni cambios de dependencias; desplegar API y OPS.

Evidencia de producción:

- Commit activo: `041231ebfa162a5f0613eb8545811c2f64e181cc`; anterior: `56900716092a441db9a93f998249794a4dd804d3`.
- Bundle SHA-256: `eeb6442769dab6ec5ffbb43fb5d259f96bce8d570996dfde441d73bcfbc6111a`.
- API: `sha256:1d44fd95ff59a8f704c1e15cea822732c3a7c056e2f37aa48b939719d41127c0`, con etiqueta OCI del commit comprobada.
- OPS: `sha256:e7ad371127d4803af3d6b1c4c90f57d1be95eb5bab59313dfbb2c58f669fbf0a`.
- Respaldo previo `/backups/divoc_20260918_084855.sql.gz` (2.5 MB), integridad gzip aprobada. Almacenamiento local; Restic no configurado.
- Salud API/base de datos `ok`, cinco portales HTTP 200, arranque sin errores.
- El asset público de OPS `index-ezdAEBJZ.js` coincide byte por byte con el build local validado (SHA-256 `2143e9454ef151c613aaceb0f2b90ad2754955472551690074c0f0bef4be45d4`).
- Cotización del caso: `COT-20260918-5CD838-V1`, aceptada a las 14:53:15 UTC. PDF aceptado SHA-256: `6522f45d6f17c07f0c90640d36155e79cdf9f7b997cd38b8b6743e03f35fb90c`.
- Corrección ejecutada con la cuenta técnica ADMIN DIVOC y auditoría adicional `reservation_quote_repair`, identificando mantenimiento autorizado y la confirmación original. Se mantuvieron fecha de confirmación y estados `in_progress` / `finishing`.
- Lectura del servicio DRIVER: `directCollectionBlockReason: null`, importe cotizado 450.00 MXN, Waiting Time 0.00, método `card_zettle`; sin registro de pago ni cierre del viaje.

Rollback de aplicación (conserva la aceptación auditada y los datos):

```sh
cd /opt/divoc
git checkout --detach 56900716092a441db9a93f998249794a4dd804d3
docker image tag divoc-rollback-api:pre-confirm-quote-20260918 divoc-prod-divoc-api:latest
docker image tag divoc-rollback-ops:pre-confirm-quote-20260918 divoc-prod-divoc-ops:latest
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-build --no-deps divoc-api divoc-ops
```
