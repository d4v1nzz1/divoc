# 07 - Seguridad

## Controles encontrados

- Helmet global.
- CORS por `CORS_ORIGINS`.
- Rate limit global y overrides en rutas concretas.
- JWT access token y refresh cookie httpOnly.
- Refresh tokens hasheados y rotados.
- RBAC por `requireRole`.
- Audit logs en mutaciones relevantes.
- Backups admin-only via API.

## Hallazgos

| ID | Severidad | Hallazgo | Evidencia | Estado |
|---|---|---|---|---|
| SEC-001 | P1 | Script de provision de clientes contiene contrasenas iniciales estaticas | `packages/db/create-client-portal-users.ts` | Abierto |
| SEC-002 | P1 | No se verifico audit de dependencias por bloqueo de salida a npm registry | `pnpm audit` bloqueado | Abierto/no verificado |
| SEC-003 | P2 | Access tokens en localStorage en frontends | `apps/*/src/lib/api.ts` | Abierto |
| SEC-004 | P2 | No hay CI visible para lint/test/security gates | `.github` sin archivos | Abierto |
| SEC-005 | P2 | Geocoding tiene ruta no RBAC y ruta publica; confirmar abuso/costos | `routes/geocoding.ts` | Abierto |
| SEC-006 | P2 | No se verificaron CSRF, XSS, subida de archivos, traversal con pruebas dinamicas | Auditoria estatica | Abierto |

