# 10 - Backup y restore

## Encontrado

- `docker/backup.sh`, `docker/backup.cron`, contenedor `divoc-backup`.
- Produccion contempla volumen `postgres_backups` y variables Restic/AWS opcionales.
- API expone listado/descarga de backups admin-only.

## No verificado

- Ejecucion reciente de backup.
- Restore completo en entorno limpio.
- RPO/RTO real.
- Cifrado efectivo/Restic repository productivo.
- Alertas por fallo de backup.

Conclusion: preparacion productiva no puede superar 90% segun la propia regla de la auditoria, porque no existe restauracion comprobada.

