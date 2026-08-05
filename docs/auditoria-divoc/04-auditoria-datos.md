# 04 - Auditoria de bases de datos e integridad

## Fuentes de datos encontradas

| Aplicacion | Entidad | Operacion | Base | Esquema | Tabla | Fuente oficial |
|---|---|---|---|---|---|---|
| API | usuarios/auth | CRUD/session | PostgreSQL | public | users, refresh_tokens | Prisma |
| API | clientes | CRUD/CxC | PostgreSQL | public | clients, invoices, payments | Prisma |
| API | reservaciones | CRUD/flujo | PostgreSQL | public | reservations, reservation_events, reservation_stops | Prisma |
| API | itinerarios | multi-tramo | PostgreSQL | public | itineraries, itinerary_passengers, reservation_passengers | Prisma |
| API | drivers/unidades | asignacion/disponibilidad | PostgreSQL | public | drivers, vehicles | Prisma |
| API | patrimonial | bloqueos/liberacion | PostgreSQL | public | patrimonial_records, vehicle_expenses, fuel_logs | Prisma |
| API | facturacion previa CFDI | notas/cotizaciones/invoices | PostgreSQL | public | service_notes, service_quotes, invoices | Prisma |

## Evidencia local

- Contenedor DB local: `divoc-postgres`, healthy.
- Tablas publicas: 37.
- Migraciones aplicadas: 33.
- Conteos locales: 56 usuarios activos, 42 clientes, 122 reservaciones, 21 servicios, 3 invoices, 19 vehiculos, 7 choferes.
- Checks ejecutados: reservaciones sin cliente, servicios sin reservacion, stops sin reservacion, pagos sin invoice/servicio: 0 en todos.

## Riesgos

- No se ejecuto auditoria completa contra produccion.
- No se valido restore.
- No se validaron todos los duplicados/fechas imposibles/solapes; se agregaron scripts read-only para ampliar.
- Hay pruebas DB reales omitidas, por lo que integridad end-to-end con DB no queda 100% cubierta por CI local.

