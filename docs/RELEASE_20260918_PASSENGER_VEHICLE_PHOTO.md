# Foto de la unidad asignada en el portal del pasajero

Publicado en Hetzner el 2026-09-18; comprobaciones finales a las 19:30 UTC.

- Release: `release-20260918-passenger-vehicle-photo`.
- Commit: `f24208c3c38b88feb4a9924eae48c93da502e28f`.
- Commit previo del servidor: `4a409b8e6246aa0b5cfe4d2b9606a18ea3429cf3`.
- Bundle: `deliverables/divoc-release-20260918-passenger-vehicle-photo.bundle`.
- SHA-256: `f1d3294dbdf328bcb3aba58bb35ca265ff8fcbd53fa5f8427c310bf1e706d92b`.
- Respaldo: `/backups/divoc_20260918_132613.sql.gz` (2.9 MB, gzip verificado; respaldo local).

El portal consultaba los datos de la unidad, pero no su imagen. Ahora muestra la primera foto según el orden de Flotilla (`sortOrder`, `createdAt`), con encuadre completo en la tarjeta de equipo asignado. Si falta la foto o falla su carga, conserva los datos y el icono de unidad.

El API entrega una URL de foto vinculada al enlace privado del pasajero. La ruta valida existencia y vigencia del enlace, resuelve servicios fusionados y sirve únicamente la portada de la unidad actualmente asignada. No admite elegir otra unidad ni expone el endpoint privado de Flotilla. La respuesta binaria usa `Cache-Control: private, no-store`; el JSON del viaje no incluye los bytes ni la galería.

Solo se reconstruyeron API y passenger, sin migración ni modificación de datos. La consulta de producción confirmó que las 12 unidades tienen fotos; el Sentra EGY831B tiene una.

Validación: 22 pruebas de servicio/rutas, typecheck del API, build del portal, revisión visual con las imágenes guardadas del conductor y del Sentra, y prueba de navegador local y publicada en seis idiomas y anchos de 320 a 1440 px. Se verificaron imágenes ausentes/dañadas y unidad pendiente. El navegador utiliza respuestas interceptadas y no modifica datos reales. Se amplió a 30 segundos el tiempo de navegación de la prueba para cargar los assets publicados.

La comprobación del endpoint público confirmó que los 155178 bytes WebP de la foto coinciden exactamente con Flotilla, y que un enlace desconocido recibe 404. Los siete assets del pasajero y los siete de OPS coinciden con sus builds locales. API y base de datos reportan estado `ok`.

Imágenes activas:

- API: `sha256:2808bb7adf54b6e6f70c12aac484519ece6be20d30e56441ea5fe0beaa5ecacb`.
- Passenger: `sha256:dc8cdfa0df2d3c6fde3d9dee2ba8bb44504b7fe21fa57794acacd1abea88947e`.

## Reversión

En `/opt/divoc`, confirmar que no existe un despliegue posterior antes de ejecutar:

```bash
docker tag divoc-rollback-api:pre-passenger-vehicle-photo-20260918 divoc-prod-divoc-api:latest
docker tag divoc-rollback-passenger:pre-passenger-vehicle-photo-20260918 divoc-prod-divoc-passenger:latest
git checkout --detach 4a409b8e6246aa0b5cfe4d2b9606a18ea3429cf3
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-deps --force-recreate divoc-api divoc-passenger
```
