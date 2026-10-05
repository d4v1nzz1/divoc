# Manuales 7 y 8 — acceso exclusivo ADMIN

## Alcance

- **7. Administración, talento y permisos:** siete pasos, cinco capturas; cuentas, roles, expedientes, cambios de acceso, bajas y Auditoría.
- **8. Reportes y control administrativo:** ocho pasos, seis capturas; catálogo, períodos, exportaciones, movimientos, estados gerenciales, comisiones y revisión de diferencias.
- Fuentes Markdown y HTML autónomos bajo `docs/Manual de Usuario - …`. Once imágenes en `docs/recursos/manuales-admin/`, diez capturadas con API completamente interceptada y una del ejemplo documental sintético anterior. Sin escrituras de negocio.
- Nueve manuales para ADMIN; los siete anteriores se conservan para OPS y Coordinación.

## Protección de los documentos

Los HTML de estas dos guías se empaquetan exclusivamente en `apps/divoc-api/private/manuals/`. No se copian a `public/manuales` ni al bundle de OPS. El endpoint `GET /api/learning/manuals/:filename` permite sólo nombres publicados y exige JWT de una cuenta ADMIN actualmente activa. Anónimo recibe 401; otra función recibe 403; un token cuyo rol ya no corresponde a la cuenta recibe 401. Las respuestas usan `Cache-Control: private, no-store`.

El lector solicita el archivo con Authorization, conserva el HTML en memoria y entrega apertura/descarga mediante Blob. No coloca credenciales en enlaces. Revoca la URL temporal al salir o cambiar de documento; no persiste los documentos en localStorage. Las copias descargadas por un administrador son autónomas y deben custodiarse como documentación administrativa.

## Mantenimiento

1. Editar la fuente Markdown y, si cambia la interfaz, capturar nuevamente con `scripts/capture-admin-manuals.cjs`.
2. Ejecutar `python scripts/build-operational-manuals.py`. El generador mantiene separados los destinos público y privado y emite el manifiesto ADMIN con hashes.
3. Actualizar los conteos del catálogo si cambia el número de capítulos o capturas.
4. Verificar API, lector y acceso por rol antes de publicar **API y OPS**. Si sólo cambia el contenido de estas guías, el archivo de producción pertenece a API.

## Validación

- Nueve pruebas API: autenticación, HEAD, roles, cuenta desactivada, cambio de rol, HTML íntegro, caché y nombres permitidos.
- Veinte pruebas existentes de OPS.
- Compilaciones de producción API y OPS aprobadas. Diez comprobaciones nuevas de catálogo/lector y dieciocho recorridos de regresión a 1440/390 px aprobados: imágenes, índice, zoom, impresión, HTML íntegro, lectura sin red, apertura independiente, foco, reintento y cambio de rol. Cero errores JavaScript y escrituras de negocio. Evidencia: `docs/evidencia/manuales-admin/`.
- Los pasos se contrastaron con las pantallas y servicios actuales. Se explican las limitaciones de filtros de exportación y se conservan las políticas de propinas pendientes con contabilidad.

## Publicación

Despliegue directo a Hetzner autorizado por Daniel. Pendiente de completar validación, activar API/OPS y registrar release, respaldo y comprobaciones productivas. No requiere migraciones ni cambios en reglas de negocio.
