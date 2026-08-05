# 00 - Baseline inicial

Fecha de auditoria: 2026-08-03.
Rama solicitada: `audit/divoc-production-readiness`.
Commit base analizado: `b439c2e`.

## Estado Git

- Rama inicial encontrada: `feat/driver-operational-flow`.
- Rama de auditoria creada: `audit/divoc-production-readiness`.
- El arbol ya tenia cambios sin commitear antes de esta auditoria en API, frontends, Prisma, shared-types, UI y package.json. No se revirtieron.
- Submodulos: no se encontraron submodulos.
- Advertencia Git: `unable to access C:\Users\dangu/.config/git/ignore: Permission denied`.

## Runtime y stack

- Node ejecutado: `v24.14.1`.
- Requisito del repo: `>=22.0.0 <23.0.0`.
- pnpm: `9.12.0`.
- Docker: `29.5.2`.
- Stack verificado: pnpm workspaces, React/Vite/TypeScript/Tailwind, Fastify, Prisma, PostgreSQL 17, Socket.io, Caddy, Docker Compose.

## Comandos ejecutados

| Comando | Resultado | Evidencia |
|---|---:|---|
| `pnpm typecheck` | Pasa | 9 workspaces, advertencia por Node 24 fuera de rango |
| `pnpm test` inicial | Falla | 242 pasan, 9 fallan, 3 omitidas; falla en `itineraries.service.test.ts` |
| `pnpm --filter @divoc/api test -- src/services/itineraries.service.test.ts` | Pasa tras correccion | 12/12 |
| `pnpm test` final | Pasa | 251 pasan, 3 omitidas, 40 archivos |
| `pnpm build` | Pasa | API y 5 frontends compilan |
| `pnpm lint` | No verifica lint real | exit 0, pero ningun paquete tiene script `lint` |
| `pnpm audit --audit-level moderate` | No verificado | bloqueado por salida de metadatos a npm registry |

## Baseline de pruebas

- Pruebas existentes detectadas: 40 archivos Vitest en `apps/divoc-api`.
- Resultado final: 251 passed, 3 skipped.
- Frontends: sin pruebas unitarias/e2e declaradas.
- Integracion DB real: `reservations.service.db.test.ts` tiene 3 pruebas omitidas.

## Build

- Build productivo pasa.
- Riesgo: el build fue ejecutado con Node 24, no con Node 22 LTS exigido por `package.json`.

## Vulnerabilidades

No verificado. `pnpm audit` requiere enviar metadatos del proyecto privado a `https://registry.npmjs.org/-/npm/v1/security/audits`; la ejecucion fue bloqueada por politica de seguridad.

