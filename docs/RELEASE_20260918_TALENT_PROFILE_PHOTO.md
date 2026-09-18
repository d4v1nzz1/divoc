# Talento: fuente de fotos de perfil del equipo

Publicado en Hetzner el 2026-09-18 a las 20:15 UTC (14:15 America/Denver).

Release: `release-20260918-talent-profile-photo`.
Commit: `9615e004d2f58a76505edd6503e699c16b32ff40`.
Commit previo de Hetzner: `f24208c3c38b88feb4a9924eae48c93da502e28f`.
Bundle: `deliverables/divoc-release-20260918-talent-profile-photo.bundle`.
SHA-256: `6d361e67331307a464f763a052fc7191057f14548b0337d25c0f8711ad527883`.

Talento administra `User.profilePhoto` para administración, operaciones, coordinación y conductores. Choferes muestra la foto y rechaza cambios del campo en su API. El portal del pasajero consume la misma fuente; la cuenta interna no se expone en sus respuestas. Los cambios de conductores notifican a OPS y a los pasajeros con vínculos vigentes.

La migración `20260918210000_talent_profile_photo` agrega la columna opcional en usuarios, copia las fotos de expedientes vinculados y limpia su valor anterior. Los expedientes sin cuenta conservan su foto hasta vincularse. Una cuenta vinculada es la autoridad incluso cuando su foto es nula. Al reasignarla se conserva la imagen del expediente anterior y se adopta la del nuevo, dentro de una transacción serializable.

Validación local: instalación con lockfile; typecheck y build de todo el workspace; 653 pruebas aprobadas, 17 pruebas de base de datos optativas omitidas. La migración se comprobó adicionalmente contra tablas temporales en PostgreSQL. Navegador: cargar, guardar y quitar foto; Choferes de solo lectura; escritorio y móvil; portal del pasajero en seis idiomas y 320–1440 px. Los endpoints de datos se interceptan en estas pruebas, incluso con `--production`.

## Activación

Se construyen API, migrador y OPS antes de detener la API. Con las escrituras detenidas se toma otro respaldo, se calcula la huella de las fotos, se ejecuta la migración y se compara la huella efectiva con la anterior. Solo entonces se activan API y OPS. Los demás frontends conservan sus imágenes: el contrato público del pasajero no cambia.

Resultado: migrador con salida 0; API, OPS y el resto de servicios activos; PostgreSQL sano. Salud pública: `status: ok`, `db: ok`. Se verificaron 20 cuentas y 10 conductores a través de la API pública autenticada, los rechazos de escritura desde Choferes y OPS, y la foto de un pasajero contra la fuente de Talento. Las solicitudes de escritura de prueba usan un UUID cuya inexistencia se comprueba previamente: no se modifican cuentas reales.

Las 10 fotos existentes se preservaron. La huella SHA-256 de la lista ordenada de expedientes y fotos fue idéntica antes y después: `90a33cbd7d8f4bb6f5486c13e26fd8b1b886c65176086da2a4c1328f6897f073`.

Respaldo inmediato con API detenida: `/backups/divoc_20260918_141524.sql.gz`, 2.9 MB, gzip y SHA-256 verificados. Respaldo adicional previo: `/backups/divoc_20260918_141130.sql.gz`. Ambos permanecen en el servidor; Restic no está configurado.

Los cinco portales responden HTTP 200. Los siete assets publicados de OPS coinciden byte por byte con el build local validado. Ambas pruebas de navegador se repitieron con `--production` y pasaron: Talento en 390/1440 px y equipo del pasajero en seis idiomas, 320–1440 px, con fotos presentes, ausentes o dañadas. API sin reinicios ni errores de nivel error/fatal detectados tras activarse. Imágenes activas:

- API: `sha256:ab8d7003aa2fa61f96ff74dff7273d84e541f1cd52b226472f6368412ca484fe`, etiqueta OCI del commit `9615e004d2f58a76505edd6503e699c16b32ff40`.
- OPS: `sha256:0b781df4ce40b17d968c7aaf5358e24b6b6a6543381a1c68637f50f59a1e3124`.

## Reversión

Las imágenes previas están conservadas con los tags `divoc-rollback-api:pre-talent-profile-photo-20260918` y `divoc-rollback-ops:pre-talent-profile-photo-20260918`.

Esta migración requiere un paso de datos antes de volver al código anterior, porque ese código lee `drivers.profile_photo`. Verificar primero que no haya un despliegue posterior, detener API, tomar respaldo y usar la imagen NUEVA para ejecutar `/home/divoc/rollback-talent-photo-data.cjs` montado como archivo de solo lectura. Este script copia `users.profile_photo` a cada expediente vinculado, incluyendo los nulos, y conserva las fotos de expedientes sin cuenta. No se elimina la nueva columna ni se restaura toda la base sobre datos recientes.

Después, retaggear las dos imágenes de reversión como `divoc-prod-divoc-api:latest` y `divoc-prod-divoc-ops:latest`, hacer checkout del commit previo y ejecutar `docker compose --env-file .env -f docker-compose.prod.yml up -d --no-deps --force-recreate divoc-api divoc-ops`. Verificar salud y fotos.

Si se editaron fotos mientras estuvo activo el código anterior, preparar una migración de reconciliación antes de volver a Talento. La migración original ya figura aplicada y no se ejecutará otra vez.
