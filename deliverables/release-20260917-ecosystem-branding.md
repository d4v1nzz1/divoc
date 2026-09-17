# Publicación completada en Hetzner

- Fecha: 2026-09-17.
- Tag: `release-20260917-ecosystem-branding`.
- Commit: `2868046fa17929cd4440a987f8baafbac6e71b53`.
- Bundle: `divoc-release-20260917-ecosystem-branding.bundle` (historial completo, verificado).
- SHA-256: `f12e8b82537691150c168e5d831301061311f22c22d57f8da0880eb43194250b`.
- Incluye los cambios de aplicaciones pendientes: identidad visual en cinco portales, portada y traducciones, y cambios ya versionados de cotizaciones y notas de servicio PDF.
- No incorpora archivos locales de entorno, registros de navegación ni scripts demo pendientes de desarrollo.

## Validación del commit exacto

Se creó una copia limpia en `%TEMP%/divoc-release-2868046`:

- Instalación offline con lockfile congelado y generación Prisma: correctas.
- `pnpm typecheck`: correcto en todo el workspace.
- `pnpm build`: correcto (API y cinco frontends).
- `pnpm test`: 603 aprobadas y 6 omitidas por la configuración de integración existente.
- Compose de producción validado con `.env.production.example` y `config --quiet`.
- `pnpm lint`: no hay scripts de lint en los paquetes; no se considera una revisión de lint efectiva.
- Advertencias de compilación: tipo de módulo del preset de tokens y tamaño de chunks de Ops.

## Estado real de publicación

**Desplegado el 2026-09-17 a las 19:24 UTC (13:24 America/Denver).** El bloqueo de SSH era una regla UFW que no incluía la IP de salida actual. El usuario agregó la regla y se restableció el acceso.

- Versión anterior: `95edaf8f8cd34dbd2fc2b8574d3ebef05267fd6e`.
- Respaldo previo: `/backups/divoc_20260917_131903.sql.gz`, 2.4 MB, validado con `gzip -t` y SHA-256 dentro de `divoc-backup`. Respaldo local; Restic no está configurado.
- Se invocó el respaldo mediante `sh /scripts/backup.sh` porque el archivo montado no tenía permiso de ejecución.
- Bundle transferido y hash verificado; checkout exacto del commit indicado, sin modificaciones a archivos versionados del servidor.
- Siete imágenes construidas: API, migrador y cinco portales. Base de datos, proxy y contenedor de respaldos permanecieron activos.
- Migrador finalizó con código 0: 74 migraciones reconocidas, ninguna pendiente.
- API y base de datos: `status: ok`, `db: ok`. API y cinco portales activos con cero reinicios; cero entradas de error/fatal del API desde la activación.
- Los cinco dominios principales sirven el SVG exacto y favicon nuevos. Verificados en navegador a 1440 y 375 px, sin errores JavaScript ni desbordamiento en las vistas revisadas.
- Barra expandida y contraída de Ops verificadas con una sesión sintética aislada y tráfico API/WebSocket bloqueado; no se modificaron datos reales para la prueba visual.
- Evidencia local: `.logs/brand-production/results.json` y capturas en ese directorio.

## Reversión preparada

Las seis imágenes de aplicación anteriores quedaron etiquetadas como `divoc-rollback/<nombre-del-contenedor>:pre-branding-20260917`. El SHA e identificadores de imagen anteriores están registrados en `/home/divoc/release-20260917-ecosystem-branding-previous-sha.txt` y `/home/divoc/release-20260917-ecosystem-branding-previous-images.txt`.

La bitácora de construcción está en `/home/divoc/release-20260917-ecosystem-branding-build.log`. No hubo cambios de esquema en esta publicación.
