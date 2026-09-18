# Catálogo y agrupación por centros de costos

Desplegado y verificado en Hetzner el 2026-09-18 a las 00:34 America/Denver.

- Tag: `release-20260918-cost-centers`.
- Commit desplegado: `56900716092a441db9a93f998249794a4dd804d3`.
- Commit previo: `1ae5e6864042bed283b2e296699ad90361473c7a`.
- Bundle SHA-256: `e78ca510f1fedf65d586626ddaddf8aacf8f5734441c821e39299855dc9760ac`.
- Imagen API activa: `sha256:cc102f24bb267bc6a247798c4501f4b10f229311ca09f9611523811e86486d72`.
- Imagen DIVOC Clientes activa: `sha256:5dfb87194c83f5833163f52b70310c3e26fb1ec73c83e1376665655745878c6d`.

El portal corporativo incorpora un catálogo de centros de costos aislado por empresa. Cada centro tiene código, nombre, descripción, color y estado. Los clientes pueden crearlos, editarlos, desactivarlos y reactivarlos; el formulario de pasajero usa un selector validado contra el catálogo de la empresa. El directorio permite filtrar y alternar entre lista y agrupación con conteos y color identificador. La búsqueda ahora incluye puesto, departamento y centro de costos.

Las migraciones crean el catálogo, conservan el texto histórico y enlazan los pasajeros existentes. A cada catálogo migrado se le asignan colores distintos. Para DEZZ se verificaron cuatro centros (`CC-100` a `CC-400`), cinco pasajeros por centro, 20 pasajeros totales y 20 vinculados.

Validación:

- Migración aplicada primero en PostgreSQL local y después en producción; ambos registros de Prisma terminaron correctamente.
- Esquema Prisma válido, `git diff --check`, typecheck integral y build integral aprobados.
- Suite API: 618 pruebas aprobadas y 11 pruebas de base de datos opcionales omitidas según configuración.
- Prueba de navegador local y sobre los activos publicados: catálogo, creación, selector de pasajero, filtro y agrupación aprobados. En producción todas las llamadas API de esa prueba fueron interceptadas y no modificaron datos reales.
- Salud API/base de datos en `ok`; los cinco portales canónicos respondieron HTTP 200; sin errores de arranque de API o DIVOC Clientes.
- Respaldo previo `/backups/divoc_20260918_003023.sql.gz` (2.5 MB), con integridad gzip aprobada. El script informó almacenamiento local porque Restic no está configurado.

Rollback de aplicación: las migraciones son aditivas y el código anterior ignora las tablas/columnas nuevas. Las imágenes anteriores se conservaron como `divoc-rollback-api:pre-cost-centers-20260918` y `divoc-rollback-client:pre-cost-centers-20260918`.

```sh
cd /opt/divoc
git checkout --detach 1ae5e6864042bed283b2e296699ad90361473c7a
docker image tag divoc-rollback-api:pre-cost-centers-20260918 divoc-prod-divoc-api:latest
docker image tag divoc-rollback-client:pre-cost-centers-20260918 divoc-prod-midivoc-client:latest
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-build --no-deps divoc-api midivoc-client
```
