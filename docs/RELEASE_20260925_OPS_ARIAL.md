# Arial en DIVOC Ops

Publicado en https://ops.cdivoc.com el 25 de septiembre de 2026 a las 19:13:27 UTC.

- Commit: `1784b2955569ccd7a65db17daed80755263c8766`.
- Tag: `release-20260925-ops-arial`.
- Base productiva: `e990b3b532ebd75bbcf40ab9203cf26acf5ce6e1`.
- Rama: `release/ops-arial-20260925`.
- Worktree: `C:/Users/dangu/AppData/Local/Temp/divoc-ops-arial-20260925`.
- Bundle: `deliverables/divoc-release-20260925-ops-arial.bundle`.
- SHA-256: `2836d814c2e1bb1e6b89de0e6f983f28949e697d1519e0e3ff3016507a3ba7e4`.

La interfaz usa Arial Regular y Bold con una escala semántica para títulos,
secciones, paneles, navegación, contenido, auxiliares e indicadores. Se retiraron
las descargas de Google Fonts. La escala está en `apps/divoc-ops/TYPOGRAPHY.md`.
El cambio se aplicó sobre la versión productiva vigente, conservando consolidaciones
y horarios de servicios. Solo se reconstruyó y recreó `divoc-ops`.

## Verificación

- Compilación TypeScript/Vite correcta en el worktree de release y en Docker.
- Dashboard y acceso comprobados en Chrome a 1920, 1366 y 390 px, antes y después
  de publicar; Arial, tamaños y pesos esperados, sin errores de JavaScript,
  descargas de Google Fonts ni desbordamiento horizontal del documento.
- Las verificaciones del dashboard interceptan todas las API con datos simulados;
  no se crearon ni modificaron datos reales.
- HTML y siete assets publicados coinciden por SHA-256 con la compilación local.
- Salud real de API y DB: `ok`. Ops activo con cero reinicios al verificar.
- API, otros cuatro portales, PostgreSQL, Caddy y backup conservaron imagen y hora
  de arranque.
- Scripts y capturas: `.logs/ops-typography/` en el workspace original.
- Logs remotos: `/home/divoc/ops-arial-build.log` y `ops-arial-backup.log`.

## Respaldo y reversión

Respaldo: `/backups/divoc_20260925_131222.sql.gz`, 6.8 MB, gzip verificado.
SHA-256: `b3691d7b4ee698c8bdea707e17a08e87e77631392e26019a1533ff51560f64db`.
Se conserva en el servidor; Restic no está configurado. No hubo migraciones.

Imagen nueva: `sha256:7745388fcaf139a042799a63036385552305bef52698498ea2580e19b0a2cb36`.
Imagen anterior: `divoc-rollback/divoc-ops:pre-arial-20260925`.
Tras comprobar que no hay una publicación posterior, desde `/opt/divoc`:

```bash
docker compose --env-file .env -f docker-compose.prod.yml \
  -f /home/divoc/ops-arial-rollback.yml \
  up -d --no-build --no-deps divoc-ops
```

La reversión restaura únicamente la interfaz anterior y conserva los datos.
