# Fotos en el listado de Choferes de OPS

Estado: publicado en Hetzner el 2026-09-18, aproximadamente a las 19:15 UTC.

- Release: `release-20260918-driver-avatars`.
- Commit: `4a409b8e6246aa0b5cfe4d2b9606a18ea3429cf3`.
- Commit previo del servidor: `4e81ce98bf3bc3e1ebf9eba53964e12cc877dbdc`.
- Bundle: `deliverables/divoc-release-20260918-driver-avatars.bundle`.
- SHA-256: `951f519430c5997df7af86634dc7670e428f670e1d04c618f841328c736ce941`.
- Respaldo previo: `/backups/divoc_20260918_131119.sql.gz` (2.6 MB; gzip verificado; respaldo local).

La columna Chofer sustituye las iniciales por la foto guardada en su ficha. El API ahora incluye `profilePhoto` en el resumen del listado. La miniatura circular conserva el encuadre superior; muestra un icono de persona cuando falta una foto o el archivo no carga. Guardar, sustituir y quitar la foto actualiza también el listado.

Solo se reconstruyen y activan API y OPS; sin migración. Verificación local: typecheck de API, build de OPS, ocho pruebas del servicio de choferes y navegador con fotos ausentes, dañadas, guardadas, sustituidas y eliminadas. El flujo existente del pasajero también pasó la prueba de navegador. Los endpoints de datos se interceptaron con fixtures; las pruebas no modificaron registros reales.

En producción se verificó que los diez registros del listado incluyen exactamente la foto almacenada: nueve tienen foto y uno no. El endpoint de salud confirmó API y base de datos sanas. Los siete assets de OPS coinciden byte por byte con el build local.

La prueba de navegador también pasó sobre los assets publicados: miniaturas, sustitución y eliminación de foto, recuperación tras una imagen dañada y flujo del pasajero.

Imágenes activas: API `sha256:1ca95bcc3d6514f847afb036eb0afa2e535e9070bc36ad3c850994b7e9334a64`; OPS `sha256:f23db83b490789d9963fb373b5b86f2d7ff6f1d50db8e4a4275254dfac07f09b`.

## Reversión

En `/opt/divoc`, confirmar que no existe un despliegue posterior antes de ejecutar:

```bash
docker tag divoc-rollback-api:pre-driver-avatars-20260918 divoc-prod-divoc-api:latest
docker tag divoc-rollback-ops:pre-driver-avatars-20260918 divoc-prod-divoc-ops:latest
git checkout --detach 4e81ce98bf3bc3e1ebf9eba53964e12cc877dbdc
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-deps --force-recreate divoc-api divoc-ops
```
