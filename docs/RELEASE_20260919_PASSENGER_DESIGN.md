# Portal pasajero: trayecto y ficha de servicio integrada

Publicado en Hetzner el 2026-09-19, con salud y assets verificados a las 07:11 UTC y prueba de navegador posterior aprobada.

- Release: `release-20260919-passenger-design`.
- Commit desplegado: `1fc5033617f32f5267957c3f2720a83ca1de4012`.
- Commit previo del servidor: `db91ff30ed4bc09f22d49b51e4897b0118c7ae36`.
- Bundle: `deliverables/divoc-release-20260919-passenger-design.bundle`.
- SHA-256: `5792c5950b6fb046304c41842cccaaebc3df5ad90c85e4a00ff71ca8dd5a5146`.
- Respaldo: `/backups/divoc_20260919_010631.sql.gz` (3.2 MB, gzip verificado; respaldo local).

Implementa el [plan de diseño](PLAN_20260919_PASSENGER_DESIGN.md) basado en la referencia del usuario. Encabezado compacto, saludo y estado, origen y destino conectados, etapa del servicio y mapa oscuro con reencuadre. La leyenda se consulta en un desplegable. La etapa central representa el estado del servicio, sin inventar porcentaje de avance ni ubicación GPS.

La ficha integra retrato circular, foto completa de Flotilla, modelo, color, placa, capacidad y detalles desplegables abiertos inicialmente. Los detalles usan cuatro columnas cuando hay espacio y dos en pantallas estrechas. Fecha y hora conservan la zona horaria de negocio. Las notas permanecen dentro del desplegable; el motivo de cancelación sigue visible aunque se cierre.

La acción de contacto abre el marcador telefónico únicamente cuando existe un número válido. El API incluye el teléfono guardado del conductor solo para estados `assigned` e `in_progress`, después de validar el enlace del pasajero y resolver fusiones. Si falta, muestra “Teléfono no disponible”. La solicitud de cambios conserva validación, borrador tras error, reintento y confirmación; no modifica automáticamente el servicio.

Solo API y passenger se reconstruyeron y activaron. Sin migración ni modificación de registros de negocio. Se conservaron las imágenes anteriores para reversión.

## Validación

- 32 pruebas de servicios/rutas aprobadas; typecheck de API y build del portal aprobados.
- Navegador local: 320, 390, 430, 768, 1024 y 1440 px; seis idiomas y contenido largo; ocho estados de servicio; contacto disponible/ausente; apertura de detalles por teclado; validación, fallo, reintento y confirmación de cambios.
- Fotos ausentes/dañadas, unidad pendiente y fotos de Talento/Flotilla verificadas con la prueba existente del equipo asignado.
- Recuperación del mapa ante configuración HTML, fallo del SDK y fallo de ruta; reencuadre y Google Maps real comprobados.
- Producción: diez enlaces privados y sus contactos contrastados con la asignación guardada; dos portadas públicas idénticas a Flotilla; rechazo 404 de un enlace desconocido. Las pruebas no imprimen enlaces ni teléfonos.
- Navegador contra assets publicados y mapas reales: composición, idiomas, estados, detalles y formulario aprobados. Los datos de viaje y envíos se interceptan con fixtures; no se envían solicitudes reales.
- Los siete assets de passenger y los siete de OPS coinciden byte por byte con sus builds locales. API y base reportan `ok`.

Evidencia visual del navegador publicado (datos de viaje de prueba): `.logs/passenger-design/1789801864653/portal-390.png`, `portal-768.png` y `portal-1440.png`.

Imágenes activas:

- API: `sha256:dcae611af9c72b2180585fc87d2833d80ea5a0dfbe58d723408993e1448d8e75`.
- Passenger: `sha256:5d2b81492109531fddc3d07d00301feb59c862dc2a521a1e1c613626adc743e2`.

## Reversión

Confirmar que no exista un despliegue posterior. En `/opt/divoc`:

```bash
docker tag divoc-rollback-api:pre-passenger-design-20260919 divoc-prod-divoc-api:latest
docker tag divoc-rollback-passenger:pre-passenger-design-20260919 divoc-prod-divoc-passenger:latest
git checkout --detach db91ff30ed4bc09f22d49b51e4897b0118c7ae36
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-deps --force-recreate divoc-api divoc-passenger
```

No requiere restaurar datos. Comprobar salud pública y carga del portal después de activar.
