# Talento: eliminación de cuentas desde ADMIN

Publicado y verificado en Hetzner el 22 de septiembre de 2026 a las 13:07 UTC.

Release: `release-20260922-talent-delete`.
Commit: `d537e5e0490b6156cac96975b0014107688caf53`.
Versión anterior de Hetzner: `64f75413be6793b194ff348751c5844a27862c5f`.
Bundle incremental: `deliverables/divoc-release-20260922-talent-delete.bundle`.
SHA-256: `1a50541db9977b80ed190acd185a6038937732e3b70724751228496ebdac1926`.

## Comportamiento

Talento incorpora **Eliminar** para cada cuenta, con nombre, rol y correo en la confirmación. Se debe escribir el correo de la cuenta para habilitar la acción definitiva. Solo ADMIN accede al modal y a `DELETE /api/internal-users/:id`. No permite borrar la propia cuenta ni cuentas de clientes desde este recurso.

La eliminación es permanente y transaccional. Conserva el expediente operativo del conductor y su fotografía, borra sus refresh tokens por cascada y registra identidad de la cuenta, administrador e IP en auditoría. No elimina viajes ni documentos. Las claves foráneas restrictivas impiden borrar autores obligatorios de documentos o movimientos, con respuesta 409 que indica desactivar su acceso. Las referencias opcionales siguen el comportamiento existente `SetNull`.

La verificación JWT consulta que la cuenta siga activa y conserve el rol del token. Las cuentas eliminadas no pueden seguir usando tokens de acceso anteriores. Se desconectan los sockets de la cuenta y se comprueba su vigencia en nuevas conexiones de Ops y conductores.

Sin cambios de esquema ni migraciones. Solo se reconstruyen y activan `divoc-api` y `divoc-ops`. Las cuentas reales de Ilich Álvarez no se eliminan con este despliegue.

## Validación local

- Typecheck y build de todo el workspace correctos; 715 pruebas aprobadas y 17 optativas de integración omitidas.
- PostgreSQL local, en transacciones revertidas: eliminación, cascada de sesiones, auditoría, conservación de expediente/foto, confirmación errónea, cuenta propia y bloqueo real por documento vinculado.
- Navegador a 1440, 390 y 320 px: confirmación, cancelación, bloqueo propio, respuesta de conflicto y eliminación del listado, sin errores JavaScript ni desbordamiento del diálogo.
- Socket.IO local: desconexión y rechazo de reconexión de administrador, coordinador y conductor eliminados.
- Scripts reproducibles: `scripts/verify-talent-delete.cjs` y `scripts/verify-talent-delete-db.cjs`. El primero intercepta todas las solicitudes API, incluso con `--production`; el segundo exige una base local y revierte todos los datos de prueba.

Las advertencias de compilación existentes sobre el tipo de módulo de ui-tokens y el tamaño de chunks de Ops no impidieron las compilaciones.

## Verificación en producción

- API autenticada: ADMIN lista cuentas; eliminación de UUID inexistente devuelve 404; cuenta propia devuelve 409; usuarios Ops, coordinador, conductor y cliente reciben 403; sin sesión o con token firmado de una cuenta inexistente se recibe 401.
- Navegador contra los assets publicados a 1440, 390 y 320 px: confirmación, cancelación, conflicto y eliminación del listado correctos. Estas pruebas interceptan la API y no borran usuarios reales.
- Las tres cuentas de Ilich conservan sus identificadores, roles y estado: dos coordinadores activos y un conductor desactivado. La inspección no encontró referencias restrictivas en esas cuentas.
- API y DB saludables, cinco dominios con HTTP 200, cero reinicios y cero registros error/fatal en la API tras activar. Hubo un 502 transitorio durante el arranque; el siguiente reintento y todas las comprobaciones posteriores pasaron.
- Imagen API con revisión `d537e5e0490b6156cac96975b0014107688caf53` verificada. Los otros cuatro frontends, PostgreSQL y Caddy conservaron imagen y hora de arranque.
- Log remoto de construcción: `/home/divoc/talent-delete-build.log`. Estado anterior y comparación de servicios conservados: `/home/divoc/talent-delete-previous-sha.txt` y `/home/divoc/talent-delete-unaffected-{before,after}.txt`. Capturas: `.logs/talent-delete/production-*.png`.

## Respaldo y reversión

Respaldo previo: `/backups/divoc_20260922_070504.sql.gz`, 5.0 MB; gzip y SHA-256 verificados. SHA-256: `2b7293a163e263f641a908c353c0358a139fc9b3d174fdd6329921c2383bc02b`. Respaldo local del servidor; Restic no está configurado.

Imágenes conservadas:

- `divoc-rollback/divoc-api:pre-talent-delete-20260922`
- `divoc-rollback/divoc-ops:pre-talent-delete-20260922`

Para revertir el código, tras confirmar que no exista otra publicación posterior:

```bash
cd /opt/divoc
docker compose --env-file .env -f docker-compose.prod.yml \
  -f /home/divoc/talent-delete-rollback.yml \
  up -d --no-build --no-deps divoc-api divoc-ops
curl -fsS https://ops.cdivoc.com/api/public/health
```

La reversión de imágenes no restaura cuentas que un administrador haya eliminado posteriormente. No hay migraciones que revertir.
