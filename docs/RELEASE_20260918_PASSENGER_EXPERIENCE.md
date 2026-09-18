# Portal de pasajeros: mapa y equipo asignado

Estado: publicado y verificado en Hetzner el 2026-09-18, aproximadamente a las 19:04 UTC.

- Release: `release-20260918-passenger-experience`.
- Commit: `4e81ce98bf3bc3e1ebf9eba53964e12cc877dbdc`.
- Commit previo del servidor: `220fd00208071408b27778235f3f6b00ffa376db`.
- Bundle: `deliverables/divoc-release-20260918-passenger-experience.bundle`.
- SHA-256: `b06289921ec7af8040f8d5e41c3a001ebabf11387a8ffab9174c00c21e1a931e`.
- Respaldo previo: `/backups/divoc_20260918_130000.sql.gz` (2.5 MB, servidor local; Restic no configurado).

El endpoint `/api/public/maps/config` devolvía el HTML del frontend en el dominio del pasajero. Caddy ahora lo envía al API en `pasajero.cdivoc.com` y `pasajeros.cdivoc.com`. El mapa tiene modo oscuro, carga visible, reintento, enlace externo y control para encuadrar el trayecto. La leyenda de la línea dorada depende de que el mapa y la ruta estén disponibles. El cargador elimina scripts fallidos para permitir un reintento real.

Equipo asignado muestra retrato, nombre del conductor, unidad, capacidad y placa. Las unidades siguen siendo las asignadas a cada reservación. Si falta una foto o no carga, aparecen las iniciales y un aviso; si falta la unidad, se conserva la información del conductor.

OPS → Choferes → Editar permite cargar, cambiar o quitar una foto. El navegador prepara una imagen JPEG de hasta 640 px; el API acepta datos de imagen raster con tamaño limitado y guarda `Driver.profilePhoto`. El endpoint del pasajero selecciona únicamente nombre y foto del conductor; no publica documentos, licencia, correo ni teléfono. La foto no se incluye en los registros de auditoría. Migración aditiva: `20260918193000_driver_profile_photo` (columna `drivers.profile_photo`, opcional).

El cartel de Franco se utilizó como referencia de contenido. Asociar un recorte de ese retrato quedó pendiente de la elección del usuario; las fotos pueden cargarse desde OPS sin otro despliegue.

Validaciones locales: typecheck de todo el workspace; builds de OPS y Pasajeros; 21 pruebas de servicios de conductor/portal y ruta pública; 15 pruebas existentes de rutas/mapas. Pruebas de navegador con datos sintéticos: configuración HTML y recuperación, fallo del SDK y reintento, fallo de ruta, encuadre al recibir la ruta, cartografía real de Google con el origen del pasajero, carga/guardado/eliminación de fotos, seis idiomas, 320–1440 px, foto ausente o dañada y unidad pendiente. Se interceptaron todos los endpoints de datos en las pruebas de navegador.

## Publicación

Se construyen `divoc-api`, `divoc-migrate`, `divoc-ops` y `divoc-passenger` antes de activar. Se verifica gzip del respaldo y se ejecuta la migración; tras su salida 0 se activan API y ambos frontends. Caddy se recrea para montar la versión actual del archivo y aplicar el nuevo endpoint.

La migración terminó con salida 0. API, OPS, Pasajeros y Caddy quedaron activos; PostgreSQL permanece sano. `/api/public/maps/config` en `pasajero.cdivoc.com` devuelve HTTP 200, `application/json` y configuración disponible. El servicio `RSV-202609-000236` responde con la unidad asignada y el campo opcional de foto, actualmente vacío. Los cinco portales responden HTTP 200. Ambas pruebas de navegador pasaron sobre los assets publicados, incluyendo cartografía real de Google; los datos de prueba permanecieron interceptados.

El alias `pasajeros.cdivoc.com` está contemplado por Caddy, pero no resolvió en DNS durante la verificación. La URL operativa verificada es `https://pasajero.cdivoc.com`.

Los siete assets de cada frontend (OPS y Pasajeros) publicados coinciden byte por byte con sus builds locales verificados. El endpoint público de salud confirmó `status: ok` y `db: ok`.

Imágenes activas:

- API: `sha256:71a01817536b455017e7299d007818f5cb7a35d8cc5006f452fd6cce4786b57b`.
- OPS: `sha256:23193d23314bafff9a7a14d8366f5fa20db284bebcc0eb545e24f2bd376e4e85`.
- Pasajeros: `sha256:861b4590e8f8fe108eae0fd55237566dd68b76235d8db9bad07b9bee1e97e2a0`.

## Reversión

Desde `/opt/divoc`, tras verificar que no existe un despliegue posterior:

```bash
docker tag divoc-rollback-api:pre-passenger-experience-20260918 divoc-prod-divoc-api:latest
docker tag divoc-rollback-ops:pre-passenger-experience-20260918 divoc-prod-divoc-ops:latest
docker tag divoc-rollback-passenger:pre-passenger-experience-20260918 divoc-prod-divoc-passenger:latest
git checkout --detach 220fd00208071408b27778235f3f6b00ffa376db
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-deps --force-recreate divoc-api divoc-ops divoc-passenger caddy
```

La columna opcional puede conservarse al revertir; no requiere eliminar fotos ni restaurar la base de datos.
