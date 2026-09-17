# Coordinador role

- Release tag: `release-20260917-coordinador`
- Last documented production commit: `ca3364d703d4c4893578d6f624e81bfc8d28ae19`
- Migration: `20260917120000_add_coordinador_role`
- Deployment status: pending; SSH to `5.161.226.173:22` timed out from the development workstation. The public API health endpoint remained healthy.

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

## Pending production activation

1. Restore SSH connectivity and verify the current production SHA and working tree before importing the release bundle.
2. Run the backup procedure from `DEVOPS.md` and record its output path.
3. Import the bundle, check out the release tag and record its SHA. Set `DIVOC_RELEASE_SHA` to that SHA for image builds.
4. Build `divoc-migrate`, `divoc-api` and `divoc-ops` using `docker-compose.prod.yml` and the production `.env`.
5. Run `divoc-migrate` with `prisma migrate deploy`, then activate API and OPS.
6. Verify migration status, image revision, public health, OPS availability and coordinador permissions before marking the deployment complete.

The migration only adds an enum value. A code rollback may leave that value in PostgreSQL; do not remove it or change assigned users automatically.
