# 03 - Catalogo y auditoria de endpoints

## Resumen

- Declaraciones Fastify detectadas: 141.
- OpenAPI runtime: habilitado en no-produccion mediante `@fastify/swagger` y `/api/docs`.
- OpenAPI estatico: no generado en esta auditoria.

## Familias de endpoints

| Familia | Rutas | Auth/RBAC | Consumidor principal | Estado |
|---|---|---|---|---|
| Public | health, services, reservations, contact, passenger token, geocoding | public/rate-limit parcial | cdivoc, passenger | Activo |
| Auth | login, refresh, logout, me | login publico; otros auth | todos los portales | Activo |
| Ops reservations/itineraries | reservations, itinerary, quotes, notes, merge, collection | admin/ops | divoc-ops | Activo |
| Drivers | `/api/driver/me/*` | driver | divoc-drivers | Activo |
| Clients | `/api/client/me/*` | client | midivoc-client | Activo |
| Catalogos ops | clients, drivers, vehicles, passengers, rates | admin/ops | divoc-ops | Activo |
| Finanzas | invoices, accounting, payments/tips, reports, exports | admin/ops | divoc-ops | Activo |
| Patrimonial | patrimonial-records, vehicle-expenses, fuel-logs | admin/ops | divoc-ops | Activo |
| Admin | audit-logs, backups | admin | divoc-ops | Activo |

## Hallazgos

- La mayoria de rutas privadas usan `requireRole`.
- Rutas publicas con efectos (`/api/public/reservations`, `/api/public/contact`, passenger change request) requieren revision de rate limits y antifraude por flujo.
- `GET /api/geocoding/search` aparece protegido solo por rate limit, no por RBAC; tambien existe variante publica. Se requiere confirmar intencion.
- Se detectan consumidores frontend para familias principales via `apps/*/src/lib/api.ts` y paginas.

Ver tambien `03-catalogo-endpoints.json`.

