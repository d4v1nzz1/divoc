# Drivers: tarjetas de viajes azul DIVOC

Publicado el 2026-09-18 a las 17:49 UTC en https://conductores.cdivoc.com.

- Release: `release-20260918-driver-cards`.
- Commit desplegado: `220fd00208071408b27778235f3f6b00ffa376db`.
- Commit anterior del servidor: `b8562ddcac0ed95a85b741f2f63b0ff9c4395efc`.
- Bundle SHA-256: `bf2881f5fee50b6f900591ee339f6f2c1eb3647cdccf20bfe74851d7eeb3bc51`.
- Respaldo previo: `/backups/divoc_20260918_114905.sql.gz`, 2.5 MB, gzip validado por el script de backup. Restic no configurado; respaldo local.
- Imagen activa: `sha256:e69251ea218763b63cbf7c77813d2faf67c745e0f8ba91432464e7f077e655c0`.

Hoy y Próximos usan fondo blanco y tarjetas #004D78, con Arial/Arial Bold. La distribución sigue la referencia del usuario: hora/estado, pasajero, recorrido conectado con acceso circular, pasajeros/vehículo/folio. La confirmación pendiente queda debajo del resumen con sus estados de carga/error/reintento. Las demás pantallas conservan sus superficies en esta primera etapa.

Validación: typecheck de todo el workspace, build Vite y build Docker aprobados. Lint invocado, sin scripts definidos en los paquetes. Navegador local y sobre los assets publicados: 320/375/390/430/768 px, textos largos, sin vehículo, estados vacío/error, confirmar con fallo y reintento, navegación con teclado y Próximos. Las llamadas API fueron interceptadas en una sesión sintética; las pruebas no modificaron viajes reales. Sin errores JavaScript ni desbordamiento horizontal. Los siete assets publicados coinciden byte por byte con el build local. API/base de datos sanas y cinco portales HTTP 200.

Solo se reconstruyó/recreó `divoc-drivers`; sin migraciones. Los cambios locales preexistentes de otros archivos quedaron fuera del commit.

Reversión del frontend (Ubuntu, `/opt/divoc`):

```bash
docker tag divoc-rollback-drivers:pre-driver-cards-20260918 divoc-prod-divoc-drivers:latest
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-deps --force-recreate divoc-drivers
git checkout --detach b8562ddcac0ed95a85b741f2f63b0ff9c4395efc
```

La imagen anterior conservada es `sha256:9723d20b7c0a9093b0ae87bd32b92e4934fe748ab3b36507c34cb3e1c10ecfa4`. Verificar el estado del repositorio antes de una reversión posterior.
