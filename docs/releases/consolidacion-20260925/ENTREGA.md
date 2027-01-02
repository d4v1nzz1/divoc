# Entrega: consolidación de traslados

Publicado en Hetzner el **25 de septiembre de 2026, 17:55:38 UTC**.

- Pantalla: https://ops.cdivoc.com/reservaciones/consolidaciones
- Manual web: https://ops.cdivoc.com/manuales/consolidacion-traslados.html
- Manual editable: [MANUAL_CONSOLIDACION_TRASLADOS.md](MANUAL_CONSOLIDACION_TRASLADOS.md)
- Manual PDF: [MANUAL_CONSOLIDACION_TRASLADOS.pdf](MANUAL_CONSOLIDACION_TRASLADOS.pdf)
- Plan implementado: [PLAN_ACTUALIZACION_CONSOLIDACIONES.md](PLAN_ACTUALIZACION_CONSOLIDACIONES.md)

## Versión y código

Commit: `a455f65faf5730f2c1e4b4e60d03ac64fbffcc78`.
Etiqueta: `release-20260925-consolidations`.
Rama local: `feat/consolidation-20260925`.
Base productiva: `71fb5c7c59fcc06cce24cef71fc4b40a7a31d773`.

El código se trabajó en `C:/Users/dangu/AppData/Local/Temp/divoc-consolidation-20260925`, un worktree del mismo repositorio. Los cambios previos del directorio principal se conservaron. La rama contiene la implementación; esta carpeta conserva los entregables. Antes de publicar cambios desde otra rama, incorpore esta versión para mantener soporte a las consolidaciones.

## Comprobaciones

- Tipos del monorepositorio y compilación de las aplicaciones correctos.
- 805 pruebas generales aprobadas; 41 casos condicionados omitidos en esa ejecución.
- 6 pruebas específicas con PostgreSQL aprobadas en una base aislada: identidad, reparto, operación, facturación, crédito, reversión, concurrencia, guardas y cobro directo.
- Caso 1 + 3 verificado: $646.38 + $1,939.13 = $2,585.51; dos cargos y un viaje.
- Navegador de escritorio y móvil: autorización, previsualización, confirmación, reintento y cierre. Repetido contra los archivos publicados, interceptando las API con datos simulados.
- API productiva comprobada mediante consultas autenticadas de lectura. No se crearon reservaciones ni cobros ficticios en producción.
- Cinco portales con HTTP 200; API y base de datos saludables.
- Siete archivos publicados de Operaciones y siete de Conductores comparados mediante SHA-256 contra la compilación local.
- API, Operaciones y Conductores ejecutando las imágenes construidas; cero reinicios al verificar.
- Resto de portales, PostgreSQL y proxy conservan sus imágenes y tiempos de arranque.
- Revisión de los primeros registros de la API activa: cero errores de aplicación y cero respuestas 5xx.

## Respaldo y migraciones

Respaldo verificado: `/backups/divoc_20260925_114941.sql.gz`, con checksum SHA-256. La configuración existente no tiene Restic remoto; este respaldo se conserva localmente en el servidor.

Se restauró en PostgreSQL aislado y se ensayaron ambas migraciones con la imagen nueva. Se verificó que los conteos de reservaciones, servicios y facturas y el total financiero permanecieran iguales. El contenedor de ensayo fue retirado.

Aplicadas en producción:

- `20260925180000_consolidations`
- `20260925181000_consolidation_guards`

Una primera comprobación de etiquetas activó la reversión preventiva, sin consolidaciones creadas: las imágenes web existentes no incluyen etiqueta de revisión. Se corrigió la comprobación para comparar sus identificadores de imagen, se reactivó la entrega y se verificaron además los archivos publicados. La API sí tiene la etiqueta del commit.

## Recuperación y evidencia

Servidor: `/opt/divoc`, en la etiqueta de esta entrega. Bundle, scripts y registros de despliegue en `/home/divoc/`, con prefijo `consolidation-`; bundle `divoc-release-20260925-consolidations.bundle`. Scripts locales, capturas y resultados en `.logs/consolidation/` del worktree.

Imágenes anteriores retenidas como `divoc-rollback/divoc-api:pre-consolidation-20260925`, `divoc-rollback/divoc-ops:pre-consolidation-20260925` y `divoc-rollback/divoc-drivers:pre-consolidation-20260925`.

Después de registrar consolidaciones, una reversión a lectores antiguos requiere un plan que conserve el nuevo modelo. No se debe restaurar el respaldo sobre operaciones posteriores ni volver a contar las reservaciones participantes como viajes independientes.
