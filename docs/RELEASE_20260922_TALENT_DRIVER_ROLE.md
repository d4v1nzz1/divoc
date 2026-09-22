# Talento: convertir una cuenta existente a conductor

Publicado en Hetzner el 22 de septiembre de 2026 a las 13:22 UTC.

- Release: `release-20260922-talent-driver-role`.
- Commit: `8a599e123b732e9ce5dd74b7c5bb4c10677489d1`.
- Versión anterior: `d537e5e0490b6156cac96975b0014107688caf53`.
- Bundle: `deliverables/divoc-release-20260922-talent-driver-role.bundle`.
- SHA-256: `d781fd6806767d1d803cf956d8451f58811f1261632fc792996649498e3ed536`.

El selector de rol antes mostraba Conductor únicamente si la cuenta ya tenía ese rol. Ahora lo muestra al editar cualquier cuenta existente. El administrador debe seleccionar un expediente disponible; se conserva la cuenta con su correo y contraseña. Las altas nuevas de conductores siguen iniciándose desde Choferes. La API existente aplica la vinculación y revoca las sesiones renovables cuando cambia el rol.

Solo se reconstruyó y activó `divoc-ops`. Sin cambios de API, esquema ni datos de usuarios. API, demás frontends, PostgreSQL y Caddy conservaron imagen y hora de arranque. Se comprobó que el expediente de Ilich, licencia M0123DVC, estaba disponible y sin cuenta vinculada; no se convirtió automáticamente ninguna cuenta.

## Validación

Typecheck y build de Ops correctos; 38 pruebas existentes de cuentas y permisos aprobadas. La prueba con PostgreSQL local comprobó conversión y retorno a coordinador, conservación de ID/correo/contraseña, nombre y foto del expediente, ausencia de duplicados y revocación de sesiones. Todos los datos de esa prueba se revirtieron.

Navegador local y contra los assets publicados a 1440, 390 y 320 px: selección obligatoria del expediente, exclusión de expedientes ocupados o inactivos, cambio de rol sobre la misma cuenta y retorno a coordinador. Sin errores JavaScript ni desbordamientos. Las solicitudes API se interceptaron en estas pruebas de navegador. Evidencias en `.logs/talent-role/` y scripts `.logs/verify-talent-role{,-db}.cjs`.

Cinco dominios con HTTP 200, API/DB saludables y cero errores recientes o reinicios. Log remoto: `/home/divoc/talent-role-build.log`.

## Respaldo y reversión

Respaldo previo `/backups/divoc_20260922_072144.sql.gz`, 5.0 MB, gzip y SHA-256 verificados: `a906989ebff6eb0308225d4852b521c881bef9cb5bc3d7c4bccdffcf68fcdb57`. Respaldo local; Restic no está configurado.

Imagen anterior: `divoc-rollback/divoc-ops:pre-talent-role-20260922`. Tras comprobar que no exista otro despliegue posterior, desde `/opt/divoc`:

```bash
docker compose --env-file .env -f docker-compose.prod.yml \
  -f /home/divoc/talent-role-rollback.yml up -d --no-build --no-deps divoc-ops
```

La reversión de la interfaz no revierte cambios de rol realizados posteriormente por administradores.
