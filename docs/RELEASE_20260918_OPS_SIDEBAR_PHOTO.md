# OPS: foto de Talento junto a Cerrar sesión

Publicado en Hetzner el 2026-09-18 a las 20:34 UTC (14:34 America/Denver).

- Release: `release-20260918-ops-sidebar-photo`.
- Commit: `503c665a8720e714b50ff3c632c1a2333adaf16c`.
- Commit previo de Hetzner: `9615e004d2f58a76505edd6503e699c16b32ff40`.
- Bundle: `deliverables/divoc-release-20260918-ops-sidebar-photo.bundle`.
- SHA-256: `d273cbfaf77e6fca3281a79b677eb5c65908ce7f2dda9cb562b56c66ac7337f0`.

La burbuja circular de 32 px al pie del menú de OPS muestra la foto de Talento del usuario conectado. Mantiene las iniciales si no hay foto o la imagen falla. Funciona con el menú expandido o contraído.

`GET /api/auth/me` entrega `User.profilePhoto` junto al perfil propio, sin publicar campos privados de la cuenta. OPS consulta ese endpoint con una caché separada por usuario: no requiere acceso al directorio administrativo de Talento. Se actualiza al guardar en Talento, al recuperar foco o conexión y cada minuto mientras la página está visible. La imagen no se agrega a localStorage ni al JWT.

Este release no modifica esquema ni fotos almacenadas. Actualiza únicamente las imágenes de API y OPS.

Validaciones: instalación con lockfile, typecheck y build del workspace completo, 657 pruebas aprobadas (17 pruebas optativas de base de datos omitidas). Navegador para ADMIN, OPS y Coordinador: foto propia desde una sesión existente sin foto guardada, tamaño/recorte, menú contraído, guardar/quitar foto en Talento, iniciales ante imagen dañada o ausente y cierre de sesión. Los endpoints de datos se interceptan en esas pruebas.

Respaldo previo: `/backups/divoc_20260918_143029.sql.gz`, 3.1 MB; gzip y SHA-256 verificados. Respaldo local al servidor; Restic no está configurado.

Verificación real de solo lectura: las 10 cuentas activas de ADMIN/OPS/Coordinador devolvieron por `/api/auth/me` exactamente la foto guardada en Talento; 7 tenían foto y 3 ninguna. El endpoint no expone el hash de contraseña. Salud pública: `status: ok`, `db: ok`; servicios activos y PostgreSQL sano.

La prueba de navegador se repitió sobre los assets publicados para los tres roles y pasó sin errores. Los cinco portales responden HTTP 200; los siete assets de OPS coinciden byte por byte con el build local validado. API sin reinicios ni errores de nivel error/fatal detectados después de activarse.

Imágenes activas:

- API: `sha256:5f371e1f9615d8290fb2c9d9c5ce8a46a2e861c99f2fcee11446dbb4aa2f0c3b`, etiqueta OCI `503c665a8720e714b50ff3c632c1a2333adaf16c`.
- OPS: `sha256:321bd1903d525104c4fe204244ac2e1daa627e937f31307ceb3468b0bf73e1e2`.

## Reversión

Verificar que no exista un despliegue posterior. En `/opt/divoc`:

```bash
docker tag divoc-rollback-api:pre-sidebar-photo-20260918 divoc-prod-divoc-api:latest
docker tag divoc-rollback-ops:pre-sidebar-photo-20260918 divoc-prod-divoc-ops:latest
git checkout --detach 9615e004d2f58a76505edd6503e699c16b32ff40
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-deps --force-recreate divoc-api divoc-ops
```

No requiere revertir migraciones ni restaurar datos. Confirmar salud pública y acceso a OPS.
