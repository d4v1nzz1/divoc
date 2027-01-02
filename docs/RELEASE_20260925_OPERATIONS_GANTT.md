# Gantt de Operaciones — release 2026-09-25

Publicado y verificado en Hetzner el 25 de septiembre de 2026 a las 16:24:17 UTC.

- Acceso: https://ops.cdivoc.com/operaciones?view=gantt
- Tag: `release-20260925-operations-gantt`.
- Commit: `71fb5c7c59fcc06cce24cef71fc4b40a7a31d773`.
- Base productiva: `2bbe10a3618f6550e958521f608e20387d0a903a`.
- Bundle: `deliverables/divoc-release-20260925-operations-gantt.bundle`.
- SHA-256: `5173583821d6b83d13f0f27261310f892206f5ac4bc9cfa2579a98e14fda8dfe`.
- Alcance: API y OPS. Sin migración ni seeds. Conserva las releases anteriores
  de pagos, servicios extemporáneos, descuentos y foráneos.

Comportamiento y reglas: [OPERATIONS_GANTT.md](OPERATIONS_GANTT.md).

## Validación local

- Instalación con lockfile fijo, generación de Prisma, typecheck y build completos
  del workspace aislado sobre la versión productiva.
- 797 pruebas de API aprobadas, incluidas 14 nuevas para Gantt. Las 35 pruebas DB
  opcionales se omitieron en la ejecución general; no cambia esquema ni escrituras.
- Navegador Chrome en 1600×1000 y 390×844 con APIs interceptadas: búsqueda, empalmes,
  escala, fecha, detalle, actualización manual y por WebSocket, preservación del
  desplazamiento, error recuperable y regreso a Cola operativa.
- Revisión visual de capturas de escritorio y móvil. Sin dependencias nuevas.

## Verificación publicada

- API real de solo lectura: agenda de hoy (8 servicios), ayer (12) y mañana (3),
  con 11 choferes y 12 unidades. Fechas, referencias de recursos, fotografías,
  rechazo sin autenticación y validación de fecha comprobados.
- HTML y siete assets de OPS coinciden byte a byte con la compilación validada.
- Los recorridos de escritorio y móvil pasaron sobre los assets publicados,
  con todas las APIs interceptadas: no se crearon ni modificaron servicios reales.
- Revisión OCI de API coincide con el commit de release. API/DB saludables,
  cinco portales HTTP 200, cero reinicios y cero logs error/fatal tras activar.
- DRIVER, cliente, pasajero, web, PostgreSQL y Caddy conservaron imagen y hora de
  arranque. Durante la recreación de API hubo un 502 transitorio; el reintento de
  salud y el smoke real pasaron antes de activar OPS.
- El cambio también quedó integrado en el workspace original sin sobrescribir
  los cambios locales de otras tareas. Evidencia de navegador en `.logs/gantt/`
  dentro del checkout de release.

## Respaldo y reversión

Respaldo previo: `/backups/divoc_20260925_102147.sql.gz`, 6.8 MB. Gzip y checksum
verificados: `5b2f685204a4e14d306e0e598daffb8da529cd24488380b26608073c8168d1b6`.
Permanece en el servidor; Restic no está configurado.

Imágenes anteriores: `divoc-rollback/divoc-api:pre-gantt-20260925` y
`divoc-rollback/divoc-ops:pre-gantt-20260925`. Después de comprobar que no existe
una publicación posterior, desde `/opt/divoc`:

```bash
docker compose --env-file .env -f docker-compose.prod.yml \
  -f /home/divoc/gantt-rollback.yml \
  up -d --no-build --no-deps divoc-api divoc-ops
```

Restaura las interfaces y el API previos conservando todos los datos.
Logs remotos: `/home/divoc/gantt-build.log`, `/home/divoc/gantt-backup.log`.
Comparación de contenedores ajenos: `gantt-unaffected-before.txt` y
`gantt-unaffected-after.txt` en `/home/divoc`.
