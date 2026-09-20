# Logotipos de clientes en Ops

Publicado y verificado en https://ops.cdivoc.com el 2026-09-20 a las 23:35 UTC (17:35 America/Denver).

- Release: `release-20260920-client-logos`.
- Commit publicado: `e77ca3e891b62506a9b8ba865ed8ef2beb28c071`.
- Commit previo del servidor: `d986f3357d80eb8fc357b6c475993f90dbe0586d`.
- Bundle incremental: `deliverables/divoc-release-20260920-client-logos.bundle`.
- SHA-256: `598cf247a1f830764e73b821f62fc39d95156abe99e3edd15be694e69b7c8bdf`.

## Cambio

Información del cliente permite cargar, previsualizar, reemplazar y quitar su logotipo al guardar el cliente. Acepta JPG, PNG y WebP de hasta 10 MB; la imagen se reduce a un máximo de 480 píxeles conservando proporciones y transparencia. La API limita la imagen almacenada a 250.000 caracteres y rechaza URLs y formatos no admitidos.

Clientes muestra primero el logotipo y después el nombre. Operación del día presenta logotipo y nombre antes de Folio. Ambas tablas agrupan esas dos columnas bajo CLIENTE. Los clientes sin imagen muestran un icono neutro. Cambios de cliente refrescan el Centro de Control mediante su suscripción existente.

La migración `20260920210000_client_logo` agrega `clients.logo` como TEXT nullable. Se aplicó correctamente antes de activar API y Ops. No modifica datos existentes. Los otros cuatro frontends conservaron imagen y hora de arranque.

## Verificación

- Instalación con lockfile, typecheck y build de todo el workspace correctos.
- 695 pruebas aprobadas; 17 pruebas opcionales omitidas por su configuración existente.
- Imágenes API, migrador y Ops construidas en Hetzner desde el commit publicado.
- Migración finalizada, PostgreSQL healthy, API `status: ok` y `db: ok`, cero reinicios y cero registros error/fatal después de activar.
- API autenticada pública: contrato del logotipo comprobado para los 38 clientes y los dos servicios del día. Lectura de detalle correcta; formatos inválidos y rol driver rechazados. Las comprobaciones PATCH usan un UUID inexistente y no cambian clientes reales.
- Persistencia, conservación en ediciones ajenas y eliminación comprobadas en una transacción PostgreSQL revertida; verificada la ausencia del registro temporal al terminar.
- Navegador con los assets publicados, a 1440 y 390 píxeles: carga, vista previa, creación, guardado, error recuperable, eliminación, encabezados y orden de columnas correctos; cero errores JavaScript. Estas pruebas interceptan APIs con fixtures y no guardan clientes en producción.
- Los siete assets de Ops coinciden byte por byte con el build local. Los cinco dominios principales responden HTTP 200.
- Durante el reinicio se observó un 502 en el primer intento de salud; el siguiente intento y las verificaciones posteriores fueron correctos.

Evidencia local: `.logs/client-logo-{typecheck,build,tests}.log`, `.logs/client-logos/*.png`, `scripts/verify-client-logos.cjs`. Para repetir el navegador publicado, configurar `OPS_URL=https://ops.cdivoc.com` y `PLAYWRIGHT_MODULE` si Playwright no está disponible como módulo local.

## Respaldo y reversión

Respaldo previo: `/backups/divoc_20260920_173152.sql.gz`, 3.3 MB, integridad gzip verificada. SHA-256: `73a75cf3088533e6bd60eca00f2dca33e08cf6db55fc22684264e8dfa6929d15`. Respaldo local del servidor; Restic continúa sin configurar.

Imágenes anteriores:

- `divoc-rollback/divoc-api:pre-client-logos-20260920`
- `divoc-rollback/divoc-ops:pre-client-logos-20260920`

Versiones activas:

- API: `sha256:70b7e563834f913c204fa3477dcad53696ecd1c078c72c9180a5103747c280c7`.
- Ops: `sha256:212870621d25e77f2a3f4a30ee50b3f953c360c783779ed3b5090040c22008a0`.

Tras verificar que no exista un despliegue posterior, desde `/opt/divoc`:

```bash
docker compose --env-file .env -f docker-compose.prod.yml \
  -f /home/divoc/client-logo-rollback.yml \
  up -d --no-build --no-deps divoc-api divoc-ops
curl -fsS https://ops.cdivoc.com/api/public/health
```

La reversión conserva la columna y los logotipos cargados; no requiere restaurar la base ni eliminar la migración. El servidor guarda estado previo, imágenes, comparación de frontends y registro de construcción en `/home/divoc/client-logo-*`.
