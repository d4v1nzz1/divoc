# Coordinador role

- Release tag: `release-20260917-coordinador`
- Production commit: `95edaf8f8cd34dbd2fc2b8574d3ebef05267fd6e`
- Previous production commit: `ca3364d703d4c4893578d6f624e81bfc8d28ae19`
- Migration: `20260917120000_add_coordinador_role`
- Deployment status: activated in Hetzner on 2026-09-17 at 17:15 UTC.
- Bundle SHA-256: `67473d7b37183887e4be02275fe419ef15b4fc778cdcb8c2e5f16026201f499a`
- Backup: `/backups/divoc_20260917_111313.sql.gz` (server local time in filename). Gzip integrity and SHA-256 verified; Restic is not configured, so this is a local server backup.

## Behavior

- Adds `coordinador` to Prisma, authentication DTOs, JWT types and internal account management. Administrators can create, edit and filter coordinador accounts in Talento.
- Grants access to operational modules, assignment of vehicles and drivers, reservation status updates, requests and the operations WebSocket namespace.
- Denies Talento, Auditoria, Reportes, Contabilidad and Facturacion through navigation, direct frontend routes and their API endpoints. Report exports are also denied; reservation logs, itinerary logs and service notes remain available in operational modules.
- Hides billing links and report export buttons for coordinadores. Centro de Control skips the restricted invoices request so it continues loading without causing a forbidden response and session reset.
- Existing accounts are not automatically reassigned. Administrators choose the new role in Talento.

## Validation

- 76 API tests passed, including signed-JWT route authorization, assignment permissions, internal account creation/listing/role changes and reservation request access.
- OPS production build and API TypeScript checks passed; Prisma schema validated.
- Browser checks against the built OPS frontend with synthetic API responses passed: permitted navigation, restricted direct URLs, Centro de Control without invoice requests, and administrator selection of Coordinador in Talento. No browser runtime errors.
- Migration executed against an isolated schema in local PostgreSQL within a rolled-back transaction; all five enum values were present. No production data was modified.

## Production verification

- SSH connectivity was restored after the workstation IP was allowed in both the Hetzner firewall and Ubuntu UFW.
- Built API, migration runner and OPS from the release tag. Ran the backup with `sh /scripts/backup.sh` because the mounted script was not executable.
- `prisma migrate deploy` applied the coordinador migration successfully. Verified its completed migration record and the enum value in PostgreSQL.
- Recreated API and OPS. The API image revision matches the production commit; both containers are running with zero restarts and PostgreSQL remains healthy.
- Public API health returned `status: ok`, `db: ok`.
- A short-lived signed coordinador token received HTTP 403 from internal users, audit, reports, accounting, invoices and report exports, and HTTP 200 from operational reservation, driver, vehicle, client, passenger, patrimonial and dashboard endpoints.
- Assignment and operational status endpoints passed authorization and rejected deliberately invalid payloads with HTTP 400; no live reservation was changed.
- The coordinador token connected successfully to the `/ops` Socket.IO namespace.
- Repeated browser permission checks against the published OPS frontend with intercepted synthetic API responses. Permitted navigation, direct-route restrictions, Centro de Control and administrator role selection in Talento passed without runtime errors.

The migration only adds an enum value. A code rollback may leave that value in PostgreSQL; do not remove it or change assigned users automatically.
