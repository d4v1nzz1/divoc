# 13 - Registro central de defectos

| ID | Severidad | Categoria | Componente | Titulo | Evidencia | Estado | Estimacion |
|---|---|---|---|---|---|---|---|
| DEF-001 | P1 | Calidad/regresion | API tests | Suite fallaba por mock incompleto de serviceQuote en itineraries | `pnpm test` inicial, `itineraries.service.test.ts` | Corregido | XS |
| DEF-002 | P1 | Seguridad | DB provisioning | Contrasenas iniciales estaticas para cuentas cliente | `packages/db/create-client-portal-users.ts` | Abierto | S |
| DEF-003 | P1 | Operacion | Backups | Restore no comprobado | docs/scripts backup sin evidencia restore | Abierto | M |
| DEF-004 | P1 | Calidad | E2E | Flujos criticos sin e2e automatizado | Sin Playwright/Cypress | Abierto | L |
| DEF-005 | P2 | Calidad | Lint | `pnpm lint` no ejecuta lint real | salida: no package has lint script | Abierto | M |
| DEF-006 | P2 | Seguridad | Dependencias | Audit de dependencias no verificado | `pnpm audit` bloqueado por metadata externa | Abierto | S |
| DEF-007 | P2 | Infra | CI/CD | No se encontro workflow CI en `.github` | `.github` sin archivos | Abierto | M |
| DEF-008 | P2 | Runtime | Repo | Node local 24 fuera de rango requerido | engine warning | Abierto | XS |
| DEF-009 | P2 | Arquitectura | Storage | MinIO local activo no documentado en arquitectura | `docker ps` | Abierto | S |
| DEF-010 | P2 | Seguridad | Frontends | Access token persistido en localStorage | `apps/*/src/lib/api.ts` | Abierto | M |

