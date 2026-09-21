# Web pública DIVOC — 20 de septiembre de 2026

Publicado y verificado en https://www.cdivoc.com. Activación: 23:03 UTC.

- Release: `release-20260920-public-web`.
- Commit desplegado: `efc746eb0e1c851505db8c0ea117262ef6bf616b`.
- Commit anterior del servidor: `6d95eea463023001421c038d69d619e4cdcf1d42`.
- Bundle incremental: `deliverables/divoc-release-20260920-public-web.bundle`, verificado; requiere el commit anterior.
- SHA-256: `8005f659dbef61c2e14aa9e1f54c8f3b0be4a6a948cc100e6f42cc224306f687`.

## Alcance

Hero, logotipos ilustrativos de clientes, quiénes somos, ventajas, flotilla conectada a Ops, reservaciones en tres pasos con resumen, asistencia personal y footer. La API pública de flotilla publica únicamente campos comerciales y la fotografía de portada. No publica placas, VIN, propietarios ni información operativa.

Se reconstruyeron y activaron únicamente `divoc-api` y `cdivoc-web`. Sin cambios de esquema ni migraciones. Los cuatro portales restantes conservaron imagen y hora de arranque, comprobadas antes y después. Los cambios locales de configuración del agente y scripts de datos demo quedaron fuera de la versión.

## Validación

- `pnpm typecheck` y `pnpm build`: correctos en todo el workspace.
- `pnpm test`: 692 aprobadas; 17 omitidas por las condiciones de integración existentes.
- Docker construyó ambas imágenes desde el commit exacto; etiquetas de revisión verificadas antes y después de activarlas.
- API y base de datos: `status: ok`, `db: ok`; cero reinicios y cero registros de error/fatal tras activar.
- Los cinco dominios principales respondieron HTTP 200: www, ops, clientes, conductores y pasajero.cdivoc.com.
- Flotilla productiva: 12 unidades y 12 fotografías reales, todas con HTTP 200 y tipo de imagen permitido. Contrato público comprobado sin campos privados.
- Navegador en producción: selección de unidad, captura de traslado/contacto y revisión del resumen correctas; sin errores JavaScript ni desbordamientos a 1440, 390 y 320 px.
- No se enviaron solicitudes reales para verificar el formulario. Las pruebas locales de envío/reintento usaron respuestas simuladas.
- Evidencia: `.logs/public-web-production-results.json`, capturas `.logs/public-web-production-*.png` y registros `.logs/web-release-*.log`.
- Advertencias existentes de build: tipo de módulo de ui-tokens y tamaño de chunks de Ops.

Los logotipos de clientes siguen siendo ilustrativos. Los documentos legales se solicitan por correo desde enlaces explícitos; falta incorporar los archivos definitivos.

## Respaldo y reversión

Respaldo previo: `/backups/divoc_20260920_170016.sql.gz`, 3.3 MB, comprobado mediante `gzip -t`. SHA-256: `5cc21614431fbd4c98df1e77a6c62b364c465c8e2f418968a6eadd05f977c0ed`. Es un respaldo local del servidor; Restic continúa sin configurar.

Imágenes anteriores:

- `divoc-rollback/divoc-api:pre-public-web-20260920`
- `divoc-rollback/divoc-cdivoc-web:pre-public-web-20260920`

El servidor conserva el SHA, imágenes y estado previo en `/home/divoc/public-web-previous-*.txt` y `/home/divoc/public-web-unaffected-before.txt`. Registro de construcción: `/home/divoc/public-web-build.log`.

Para revertir, confirmar primero que no exista una publicación posterior. Desde `/opt/divoc`:

```bash
docker compose --env-file .env -f docker-compose.prod.yml \
  -f /home/divoc/public-web-rollback.yml \
  up -d --no-build --no-deps divoc-api cdivoc-web
curl -fsS https://www.cdivoc.com/api/public/health
```

La reversión de imágenes no requiere restaurar la base de datos. Durante la activación hubo una respuesta 502 de salud mientras arrancaba la API; el siguiente reintento fue correcto y las comprobaciones posteriores pasaron.

## Ajuste posterior: icono de Experiencia DIVOC

Publicado a las 23:12 UTC del mismo día, por solicitud de Daniel. Se eliminó el gráfico superior y se sustituyó el inferior por `/divoc-icon.svg`, conservando su acabado tenue sobre azul.

- Release: `release-20260920-experience-icon`; commit `d986f3357d80eb8fc357b6c475993f90dbe0586d`.
- Bundle incremental: `divoc-release-20260920-experience-icon.bundle`; SHA-256 `cbe595e7c40ecb746f160f4b0e343b2e4bc75683493c0acb79929cd71f5e9360`.
- Solo se reconstruyó y reinició `cdivoc-web`; API y los cuatro portales conservaron imagen y hora de arranque. Sin cambios de datos.
- Compilación correcta y revisión local/productiva a 1440 y 390 px: gráfico superior ausente, SVG oficial cargado, opacidad 0.15, sin errores JavaScript ni desbordamientos. API y DB saludables.
- Imagen anterior guardada como `divoc-rollback/divoc-cdivoc-web:pre-experience-icon-20260920`. Para revertir este ajuste, usar esa imagen únicamente para `cdivoc-web`, con `up -d --no-build --no-deps cdivoc-web` y un override de Compose, tras comprobar que no exista otra publicación posterior.
- Evidencia: `.logs/experience-icon-production-*.png`; log remoto `/home/divoc/experience-icon-build.log`.

## Ajuste móvil del degradado

Publicado a las 23:52 UTC: `release-20260920-experience-mobile`, commit `20d0ffc0ea92962503fa4e9662e662c017631287`. El degradado termina en los primeros 45 px de la fotografía y se reserva espacio debajo del texto para dejar visible el rostro. Las reglas solo aplican hasta 639 px.

Compilación correcta; revisión local y productiva a 320, 375, 390, 430, 639, 768 y 1440 px, sin desbordamientos ni errores JavaScript. La comparación con producción previa confirmó tamaño, padding y degradado iguales en escritorio/tablet. Evidencia: `.logs/experience-mobile-production-*.png`.

Se actualizó únicamente `cdivoc-web`; API y otros portales conservaron imagen y hora de arranque. Salud API/DB correcta. Versión previa del servidor: `e77ca3e891b62506a9b8ba865ed8ef2beb28c071`. Imagen de reversión web: `divoc-rollback/divoc-cdivoc-web:pre-experience-mobile-20260920`. Sin cambios de datos. Bundle incremental `divoc-release-20260920-experience-mobile.bundle`, SHA-256 `eebd497ea7022034cb8dbb4b5d517a70414fc3428b1dd237db75e66b03b5ca35`; log remoto `/home/divoc/experience-mobile-build.log`.

## Eliminación de numeración de secciones

Publicado el 21 de septiembre a las 00:07 UTC (20 de septiembre, hora de Ciudad Juárez). Release `release-20260920-section-labels`, commit `64f75413be6793b194ff348751c5844a27862c5f`. Se retiraron los prefijos numéricos de cinco secciones y el indicador 01–05 de la portada; se conservaron los títulos y los pasos del formulario.

Build correcto; navegador local y productivo verificados a 1440 y 390 px, sin desbordamientos ni errores JavaScript. Solo se actualizó `cdivoc-web`; API y demás portales conservaron imagen y arranque. API/DB saludables. Imagen de reversión: `divoc-rollback/divoc-cdivoc-web:pre-section-labels-20260920`. Bundle incremental `divoc-release-20260920-section-labels.bundle`, SHA-256 `2ad3d41b0497e68e37d754f05e09168a6603851828f9a98340fc19d71ac4c3ce`; versión previa `20d0ffc0ea92962503fa4e9662e662c017631287`. Log remoto: `/home/divoc/section-labels-build.log`.
