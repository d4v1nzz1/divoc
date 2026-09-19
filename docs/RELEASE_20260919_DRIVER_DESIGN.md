# Drivers: Hoy y detalle de tramo

Publicado en Hetzner el 2026-09-19. Assets, salud y recorrido de navegador verificados a las 07:43 UTC en https://conductores.cdivoc.com.

- Release: `release-20260919-driver-design`.
- Commit desplegado: `6d95eea463023001421c038d69d619e4cdcf1d42`.
- Commit previo del servidor: `1fc5033617f32f5267957c3f2720a83ca1de4012`.
- Bundle: `deliverables/divoc-release-20260919-driver-design.bundle`.
- SHA-256: `47709456d00779ca6368a27bf2d27b5a7f51403e41c54cee9c0b8e9324a501ee`.
- Respaldo local: `/backups/divoc_20260919_013822.sql.gz` (3.2 MB; gzip verificado antes de activar).
- Imagen activa: `sha256:da982e2785e299c8f83cac8026350b7024377dcbe33bd18620d6d44c9087bfa9`.
- Imagen anterior conservada: `sha256:e69251ea218763b63cbf7c77813d2faf67c745e0f8ba91432464e7f077e655c0`.

La implementación adapta las dos referencias del usuario al tema azul oscuro del portal pasajero, con acentos azules, turquesa y dorados. Hoy destaca el servicio activo o el siguiente pendiente, mantiene visibles los demás servicios del día y resume los próximos. Fecha, nombre, horario, direcciones, placa, folio y conteos proceden de los datos existentes. La tarjeta permite consultar el servicio y abrir navegación sin mezclar esas acciones con la confirmación de asignación.

El detalle agrupa progreso operativo, horario, estado, contacto con pasajero, ruta y datos de pasajero/unidad. Conserva notas, paradas intermedias, sesiones de espera, transiciones, finalización y opciones de cobro. El progreso se deriva del estado operativo: no agrega porcentajes, cuenta regresiva ni tiempos de espera inventados. La espera solo aparece cuando existe una sesión. Los controles respetan el área segura del teléfono y permiten leer contenido largo sin desbordamiento horizontal.

El indicador de conexión refleja el WebSocket y conserva su estado al navegar entre pantallas. Un fallo al registrar contacto muestra error y permite reintentar; solo un conflicto HTTP 409 se interpreta como contacto previamente registrado. Próximos y navegación inferior reciben los mismos colores y espaciado.

Solo `divoc-drivers` se reconstruyó y activó. Las imágenes de API y passenger permanecieron iguales. Sin migraciones ni cambios en registros de negocio.

## Validación

- Build TypeScript/Vite aprobado; `git diff --check` aprobado para los cambios.
- `scripts/verify-driver-design.cjs`: navegador local y contra assets publicados, anchos de 320, 390, 430, 768 y 1280 px.
- Orden, selección y conteos de Hoy; varios servicios activos/pendientes, futuros, cancelados y completados; navegación a Próximos.
- Conexión en vivo conservada al abrir el detalle; direcciones reales de la fixture en enlaces de navegación.
- Fallos y reintentos de carga, confirmación, contacto, cambio de estado y llegada a parada.
- Flujo operativo hasta completar, inicio/reanudación de espera, paradas múltiples y presencia de acciones de cobro. No se registran pagos.
- Nombres largos, ausencia de unidad, teléfono, notas y cancelación; sin desbordamiento horizontal ni errores JavaScript.
- Todas las solicitudes API y WebSocket de las pruebas de navegador usan respuestas simuladas, incluyendo producción; no modifican servicios reales.
- Los siete assets publicados coinciden byte por byte con el build local. API y base de datos reportan `ok`.

Evidencia visual publicada con datos de prueba: `.logs/driver-design/1789803764775/`, archivos `hoy-390.png`, `hoy-1280.png`, `tramo-390.png` y `tramo-1280.png`.

La primera verificación publicada utilizó por error `drivers.cdivoc.com`, un dominio inexistente. Se corrigió el origen de la prueba a `conductores.cdivoc.com`, según Caddy y la arquitectura de producción, y se completó la validación. Esta corrección afecta únicamente al script de prueba; el código de la aplicación desplegada no requiere cambios.

## Reversión

Confirmar que no exista un despliegue posterior. En `/opt/divoc`:

```bash
docker tag divoc-rollback-drivers:pre-driver-design-20260919 divoc-prod-divoc-drivers:latest
git checkout --detach 1fc5033617f32f5267957c3f2720a83ca1de4012
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-deps --force-recreate divoc-drivers
```

No requiere restaurar datos. Comprobar carga de la app y salud pública después de activar.
