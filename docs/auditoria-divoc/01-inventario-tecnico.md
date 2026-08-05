# 01 - Inventario tecnico maestro

## Aplicaciones

| Componente | Ruta | Tecnologia | Proposito | Estado | Criticidad | Evidencia |
|---|---|---|---|---|---|---|
| API central | `apps/divoc-api` | Fastify, TypeScript, Prisma, Socket.io | REST, auth, reglas, realtime, jobs | Build/test pasan | Alta | `apps/divoc-api/src/app.ts` |
| Operaciones | `apps/divoc-ops` | React, Vite, Tailwind | Panel interno, reservaciones, clientes, flotilla, patrimonial, facturacion, reportes | Build pasa; sin tests frontend | Alta | `apps/divoc-ops/src/pages` |
| Sitio publico | `apps/cdivoc-web` | React, Vite | Landing y formularios publicos | Build pasa; sin tests frontend | Media | `apps/cdivoc-web/src` |
| Drivers | `apps/divoc-drivers` | React, Vite, Socket.io | Flujo operativo para choferes | Build pasa; sin tests frontend | Alta | `apps/divoc-drivers/src` |
| Passenger | `apps/divoc-passenger` | React, Vite, Socket.io | Portal de magic link por viaje | Build pasa; sin tests frontend | Media | `apps/divoc-passenger/src` |
| MiDIVOC client | `apps/midivoc-client` | React, Vite | Portal cliente, estado de cuenta, servicios, cotizaciones | Build pasa; sin tests frontend | Alta | `apps/midivoc-client/src` |
| DB package | `packages/db` | Prisma | Schema, migraciones, seed, cliente DB | 33 migraciones locales aplicadas | Alta | `packages/db/prisma/schema.prisma` |
| Shared types | `packages/shared-types` | Zod/TS | Schemas compartidos | Typecheck pasa | Alta | `packages/shared-types/src` |
| UI package | `packages/ui` | React | Componentes compartidos, itinerary builder | Typecheck/build pasan | Media | `packages/ui/src` |

## Datos e infraestructura

- Base local activa: contenedor `divoc-postgres`, imagen `postgres:17-alpine`, healthy, puerto host 5434.
- Servicio adicional encontrado: `docker-minio-1`, imagen `minio/minio:latest`, no descrito en la arquitectura base. Requiere aclaracion de uso productivo.
- Tablas locales: 37 incluyendo `reservations`, `itineraries`, `services`, `invoices`, `payments`, `patrimonial_records`, `service_quotes`, `service_notes`, `audit_logs`.
- Migraciones en repo: 33 directorios.
- Migraciones aplicadas localmente: 33.

## Variables de entorno

Se inspeccionaron nombres, no valores: `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGINS`, `PUBLIC_*`, backup/restic/AWS en ejemplos productivos, entre otras. Los valores reales de `.env` no fueron impresos.

## Senales de riesgo encontradas

- `packages/db/create-client-portal-users.ts` contiene contrasenas iniciales estaticas por cliente. Aunque el comentario las describe como credenciales de primer acceso, es riesgo P1 si se usa en produccion sin rotacion obligatoria.
- `pnpm lint` no ejecuta lint real.
- No hay CI en `.github` en este checkout.
- Frontends sin pruebas automatizadas declaradas.
- `docker-minio-1` activo pero no inventariado en arquitectura contractual.

