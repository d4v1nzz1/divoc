# Horarios de servicio y trazabilidad — entrega

Publicado en Hetzner el **25 de septiembre de 2026, 18:28:38 UTC**.

- Acceso: https://ops.cdivoc.com/reservaciones → detalle del tramo → Horarios del servicio.
- Guía funcional: [SERVICE_SCHEDULES.md](SERVICE_SCHEDULES.md).
- Commit publicado: `e990b3b532ebd75bbcf40ab9203cf26acf5ce6e1`.
- Tag: `release-20260925-service-schedules`.
- Base productiva: `a455f65faf5730f2c1e4b4e60d03ac64fbffcc78` (consolidaciones).
- Rama: `feat/service-schedules-20260925`.
- Worktree: `C:/Users/dangu/AppData/Local/Temp/divoc-schedules-20260925`.
- Bundle: `divoc-release-20260925-service-schedules.bundle`.
- SHA-256: `ffc3ecb103bf55b65b4ab9c87cc435aae21131466e66953fcd90eb31124284fb`.

## Resultado

Hub distingue programación original/conocida al migrar, programación vigente e inicio real. Administrador, Operaciones y Coordinador pueden ajustar con motivo obligatorio y referencia opcional. Cada cambio conserva valores anteriores/nuevos, autor, instante de captura y estado administrativo/operativo. La corrección de un completado conserva programación, marcas operativas, cobros y documentos emitidos.

Los reportes y exportaciones incorporan las fechas diferenciadas y la bitácora exporta los detalles del ajuste. Las consolidaciones mantienen sus reglas de programación autorizada; después de cerrar admiten la corrección real de cada tramo o viaje operativo. Las nuevas altas extemporáneas guardan el inicio real capturado en su formulario.

Los horarios anteriores se etiquetan **Programación conocida al migrar**. No se inventaron horarios originales ni reales donde no existe evidencia suficiente. No se corrigió ningún servicio real al realizar la entrega: no se proporcionó un folio específico.

## Validación

- Typecheck del workspace y compilación completa aprobados; API revisada nuevamente tras el ajuste de altas extemporáneas. Compilaciones Docker de API y Hub aprobadas.
- 812 pruebas generales de API aprobadas; pruebas opcionales de base de datos se ejecutaron por separado según alcance.
- 11 pruebas de horarios con PostgreSQL aislado: ejemplo 13:45/05:00, historial, reintento idéntico, estados, permisos, concurrencia, protección de originales, rollback al fallar auditoría, intervalos multidía, paradas pendientes y advertencias de empalme.
- 6 pruebas de consolidaciones con PostgreSQL aislado, incluyendo corrección de horarios reales tras facturar y comparación de cargos antes/después.
- Navegador local y publicado: escritorio/Administrador y móvil/Coordinador, captura real, segunda corrección, rechazo de versión desactualizada, bitácora y reprogramación asignada.
- Regresión de consolidaciones en navegador local y publicado: escritorio y móvil.
- Siete archivos publicados de Hub coinciden por SHA-256 con la compilación local validada.
- API productiva: consultas autenticadas de listado, detalle y eventos; contrato de fechas, autenticación y rechazo de solicitudes inválidas. Sin modificar servicios reales.
- API y PostgreSQL saludables; cinco portales HTTP 200. API/Hub activos, cero reinicios. Revisión inicial: 35 entradas de log, cero errores de aplicación y cero HTTP 5xx en API.
- Durante la recreación de API apareció un 502 transitorio del proxy; el reintento de salud pasó antes de activar Hub.

## Respaldo y migración

Respaldo: `/backups/divoc_20260925_122411.sql.gz`, 6.8 MB, gzip y checksum verificados. El respaldo permanece en el servidor; Restic remoto no está configurado.

Se restauró el respaldo en PostgreSQL aislado y se ensayó `20260925190000_service_schedules`. Se compararon conteos de reservaciones/servicios/facturas, total financiero y hash de fechas programadas y marcas operativas: sin diferencias. Se comprobó que cada base migrada correspondiera al horario existente y que no se fabricaran valores reales. El contenedor de ensayo fue retirado.

La migración productiva terminó correctamente. Solo se recrearon API y Hub. Conductores, Clientes, Pasajeros, sitio público, PostgreSQL y proxy conservaron sus imágenes y tiempos de arranque.

## Recuperación y evidencia

Imágenes retenidas: `divoc-rollback/divoc-api:pre-schedules-20260925` y `divoc-rollback/divoc-ops:pre-schedules-20260925`.

Tras comprobar que no existe una publicación posterior, la configuración `/home/divoc/schedules-rollback.yml` permite restaurar las aplicaciones anteriores. Conservar columnas, eventos y auditoría nuevos; no restaurar un respaldo sobre operaciones posteriores. Los lectores anteriores no muestran el horario real nuevo, por lo que debe preferirse una corrección hacia adelante cuando ya existan ajustes capturados.

Scripts, screenshots y evidencia local: `.logs/schedules/` en el worktree. Logs y scripts remotos: `/home/divoc/schedules-*`. El checkout original se conservó con sus cambios previos; la implementación vive en la rama indicada. Antes de otra publicación, partir del commit productivo para conservar esta funcionalidad y las consolidaciones.
