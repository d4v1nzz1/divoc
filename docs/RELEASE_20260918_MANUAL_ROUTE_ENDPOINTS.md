# Operaciones: asignación manual de origen y destino

Publicado en Hetzner el 2026-09-18 a las 21:03 UTC (15:03 America/Denver), con autorización de Daniel.

- Tag: `release-20260918-manual-route-endpoints`.
- Commit: `db91ff30ed4bc09f22d49b51e4897b0118c7ae36`.
- Commit previo en Hetzner: `503c665a8720e714b50ff3c632c1a2333adaf16c`.
- Bundle: `deliverables/divoc-release-20260918-manual-route-endpoints.bundle`.
- SHA-256: `26f04b4dbdeec3f51cef0516ea4a1fb9d62982140ef6bfcfa0cbfef339fbfb57`.

En el detalle de Operaciones, las reservaciones con ubicación incompleta permiten
asignar origen y destino con un clic en el mapa o mediante latitud/longitud.
Se pueden corregir posteriormente. Guardar modifica únicamente los datos geográficos;
las descripciones originales y las paradas intermedias se conservan. Los extremos
de `ReservationStop` se sincronizan en la misma transacción y se registra la
modificación en auditoría. No cambia el esquema de la base ni requiere migraciones.

`PATCH /api/routes/reservations/:id/endpoints` admite uno o ambos extremos, valida
rangos y permite ADMIN/OPS/Coordinador. Rechaza reservaciones cerradas o archivadas.
La cola y el mapa recalculan al guardar; cancelar no modifica datos y un error de
guardado conserva el borrador para reintentar.

Validación local: instalación con lockfile, typecheck y build del workspace, 678 pruebas
aprobadas y 17 pruebas optativas de base omitidas. Persistencia real comprobada en
la base local. Navegador de escritorio (1440 px) y móvil (390 px): selección por
clic, coordenadas inválidas, guardado parcial, nombres intactos, recálculo, error y
reintento, cancelación y reapertura. `pnpm lint` termina sin error, pero ningún
paquete tiene un script lint. Google Routes rechaza la IP local por la restricción
de su llave; la prueba real de trazado debe realizarse desde Hetzner.

Respaldo previo: `/backups/divoc_20260918_150135.sql.gz`, 3.1 MB, generado por el
servicio de backups con verificación gzip y archivo SHA-256. Restic no está configurado.
Se conservan las imágenes previas de API y OPS bajo etiquetas de reversión.

Verificación en Hetzner: endpoint público autenticado, permisos de los seis casos
(ADMIN, OPS, Coordinador, Driver, Client y anónimo) y rechazo de coordenadas
inválidas. El servicio desplegado guardó ambos extremos y sus paradas con auditoría
en una transacción PostgreSQL de prueba que se revirtió completa; se comprobó que
ningún registro de prueba persistiera. Google Routes respondió desde Hetzner con
un trayecto real de 8,728 metros y 203 puntos usando las coordenadas verificadas.

La prueba de navegador se repitió contra los assets publicados a 1440 y 390 px,
con APIs y SDK del mapa simulados para no modificar reservaciones reales. Los
siete assets publicados de OPS coinciden byte por byte con el build local.
API y base saludables; los cinco portales canónicos responden HTTP 200. API y OPS
sin reinicios y sin entradas de nivel error/fatal en la API después de activarse.

Imágenes activas:

- API: `sha256:d023645aa044f9dffff727c13a9ac1cd86ea1e05032c9e4e9e25462b9d921e70`, revisión OCI `db91ff30ed4bc09f22d49b51e4897b0118c7ae36`.
- OPS: `sha256:0c07bbf7faa98d2f64ea43312a9184b5bc1c99b117bfdc0342eb825de219f200`.

## Reversión

Verificar primero que no haya un release posterior. Desde `/opt/divoc`:

```bash
docker tag divoc-rollback-api:pre-manual-endpoints-20260918 divoc-prod-divoc-api:latest
docker tag divoc-rollback-ops:pre-manual-endpoints-20260918 divoc-prod-divoc-ops:latest
git checkout --detach 503c665a8720e714b50ff3c632c1a2333adaf16c
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-deps --force-recreate divoc-api divoc-ops
```

No se restauran datos ni se revierten migraciones. Las coordenadas guardadas son
compatibles con la versión anterior. Confirmar salud pública y acceso al panel.
