# Cotizaciones antes de reservar — publicación en Hetzner

Publicado el 30 de septiembre de 2026 a las 17:09:30 UTC (11:09, Ciudad Juárez).
Acceso: https://ops.cdivoc.com/cotizaciones

- Base productiva: `951e4aea0b996d8cac123cb46b648b00da1b4d2a`.
- Commit publicado: `dec1b4c70e54d344942ac9810fa9fd41a2a3a26b`.
- Etiqueta: `release-20260930-quotations`.
- Rama local: `feat/quotations-20260930`.
- Worktree: `C:/Users/dangu/AppData/Local/Temp/divoc-quotations-20260930`.
- Bundle incremental: `divoc-release-20260930-quotations.bundle`.
- SHA-256: `f948118c3673d41f3d600fabd56b8936f71ce6f31d24fbb49b12d93976faa249`.

## Entrega

Nuevo apartado Cotizaciones y modal de tres pasos para preparar propuestas antes
de reservar. Cliente o prospecto, tramos, cantidad de pasajeros, categoría de
unidad, tarifas en MXN, descuentos, vigencia, condiciones, vista previa, PDF,
correo y aceptación manual/digital. Búsqueda, estados, rechazo con motivo,
duplicación e historial de versiones.

Los borradores quedan fuera de la operación y no consumen folios RSV. Aceptar
convierte los tramos una sola vez. Los pasajeros identificados se completan antes
de asignar. La versión aceptada conserva su PDF. Las propuestas existentes de
reservaciones anteriores permanecen en sus servicios. Manual: `docs/COTIZACIONES.md`.

## Validación

- Instalación con lockfile congelado; typecheck y build del monorepo aprobados.
  Los últimos ajustes se validaron con typecheck API y build OPS completos.
- 845 pruebas generales aprobadas; 108 regresiones dirigidas aprobadas después
  de los ajustes finales del flujo compartido.
- Seis escenarios PostgreSQL en `divoc_quotations_test`: borradores, cantidades
  sin identidades, PDF sin publicar, versiones inmutables, edición obsoleta,
  rechazo, descuento inválido, vencimiento, aceptación concurrente, aceptación
  digital repetida, tramos retirados y manifiesto de pasajeros.
- Navegador a 390/1440 px sobre el build final y sobre los archivos publicados:
  creación, guardado, escritura continua, PDF, publicación y aceptación manual.
  API interceptada hacia la base local aislada durante las pruebas del sitio
  publicado. Sin correos de prueba ni escrituras de negocio en producción.
- HTML y siete assets productivos coinciden byte por byte con el build local.
- API productiva real: lectura autenticada de cotizaciones y todos sus filtros,
  rechazo anónimo 401 y parámetros inválidos 400; sin escrituras.
- API/PostgreSQL saludables; cinco portales HTTP 200; cero reinicios y cero
  errores/fatal/panic en API desde activación. Hubo un 502 transitorio mientras
  se recreaba API; el siguiente health respondió correctamente.
- Solo se recrearon API y OPS. Los otros siete contenedores conservaron imagen
  y hora de inicio. Disco: 12 GB libres después de construir.
- El repositorio no define tareas lint en sus paquetes.

## Respaldo, migración y reversión

Respaldo previo: `/backups/divoc_20260930_110703.sql.gz`, 8.5 MB. Integridad gzip
y SHA-256 verificadas. Respaldo local al servidor; Restic continúa sin configurar.
El script montado no tiene permiso ejecutable: se ejecutó mediante `sh`.

Migración `20260930170000_commercial_quotations` aplicada correctamente desde la
imagen nueva de API, antes de recrear los servicios. Agrega tres columnas a
itineraries; no elimina ni transforma datos históricos.

Imágenes activas:

- API: `sha256:f6c61c5eef3605486ef45d761a442cb5e44adb0a7c702fb92f6a3a622b4dcc8e`.
- OPS: `sha256:7fe5a60315f9175c81f0e516c55dd461d3def8454ba6547875344170a0955d4f`.

Imágenes anteriores preservadas:

- `divoc-rollback/divoc-api:pre-quotations-20260930`.
- `divoc-rollback/divoc-ops:pre-quotations-20260930`.

Después de verificar que no exista una entrega posterior, desde `/opt/divoc`:

```sh
docker compose --env-file .env -f docker-compose.prod.yml -f /home/divoc/quotations-rollback.yml up -d --no-build --no-deps divoc-api divoc-ops
```

La migración aditiva permanece aplicada al revertir. No restaurar la base ni
eliminar propuestas nuevas. El módulo nuevo dejaría de estar disponible hasta
reactivar este release.

Evidencia local en `.logs/` del worktree; scripts y registros remotos en
`/home/divoc/quotations-*`. Se preservó el workspace principal con sus cambios
previos; la implementación versionada reside en la rama/worktree indicada.
