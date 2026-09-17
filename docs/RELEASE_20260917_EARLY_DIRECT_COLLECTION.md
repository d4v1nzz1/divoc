# Early closure of deferred direct collection

Release: `release-20260917-early-direct-collection`. Status: deployed and verified on Hetzner, 2026-09-17 at 22:51 UTC.

- Release commit: `97fe4f8a5c936be9364d8421179d94e5a00a2a9b`.
- Bundle SHA-256: `bd17fd62346f64a21ca38dff4b5c34f31c4c95dce6c73d457f4e775d5afcf829`.
- Backup completed and gzip integrity verified: `/backups/divoc_20260917_164857.sql.gz` (2.4 MB, server-local).
- Previous API image: `sha256:1eb3fa0fbf6ee5d3a36715927af7d4d51a301b2ee14aa9dc85861b47021b5c2e`; previous Drivers image: `sha256:d35813c7c2884afab7208867fff9b4e5ca7cf7f07f2e3d3dc16e4ebfe86ae85e`.
- API and Drivers built and activated from the exact release SHA; API image revision verified. PostgreSQL remains healthy and the existing migrator retains exit 0; this release adds no migration.
- Health: `status: ok`, `db: ok`. All five canonical portals returned HTTP 200; zero API error-level log lines since activation.
- The mobile browser scenarios also passed against production assets with fully intercepted synthetic API responses. No production reservation/payment was created or modified by verification.
- Read-only production counts still show 63 itineraries in `per_segment`; existing services retain their behavior.

Drivers can end a Todo al Final itinerary at the current completed journey using **Finalizar servicio y cobrar**. The read-only preview lists the quoted fare and WT for each performed segment and identifies the later segments to cancel. A reason and acknowledgement are required before **Confirmar cierre y cobro**. Opening the preview or going back makes no changes.

Confirmation uses the existing itinerary lock and a single transaction: each performed segment receives its financial close/payment with its own quote, WT, contract, tax and payment method; the remaining unstarted segments are cancelled with a reason, events and audit trail. Started/financially closed later segments or incomplete earlier segments block closure. Conditional writes protect cancellation from concurrent operational starts or assignments. Financial write failure rolls back all cancellations. Retries and simultaneous confirmation cannot create duplicate payments.

Validation:

- Frozen dependency install and full workspace typecheck passed.
- Default API suite: 614 passed; 11 opt-in database tests skipped as configured.
- Dedicated migrated local PostgreSQL: five tests passed, including the existing final-collection scenario and four early-closure tests. The six-leg case collects only legs 1–3: quotes 300 + WT 150 = subtotal 450; total 522 with standard VAT and no tip. Legs 4–6 have no services/payments. Covers read-only preview, ownership, prior/future state restrictions, concurrent confirmation, retries and actual database failure rollback.
- Full workspace build passed. Mobile browser verification passed with synthetic API fixtures: read-only preview/back, correct segment and WT breakdown, future cancellation list, required reason/acknowledgement, percentage collection, blocked future segment, completed-segment recovery and normal final collection. Screenshot reviewed at 390 px.
- No schema migration or new dependencies. No workspace lint scripts are configured.

Deployment procedure used:

- Previous production SHA: `fe3dad7e621ad990dc7b254dcc7589f1dde267e5`.
- Back up PostgreSQL with `docker compose --env-file .env -f docker-compose.prod.yml exec -T divoc-backup sh /scripts/backup.sh` and retain current API/Drivers image IDs under rollback tags.
- Verify the release bundle SHA-256 and exact commit, build API and Drivers before restarting either container, then activate only these two services. Existing database migrations remain unchanged.
- Verify API/database health, exact API image revision, all five canonical portal responses and Drivers mobile flow with intercepted synthetic API fixtures. No customer data is created for browser verification.
- Rollback: restore the previous Git SHA and saved API/Drivers images, then recreate only those services with `--no-build --no-deps`. No database rollback is needed: completed/cancelled records and financial closes use the existing schema and remain readable by the previous release.

```sh
cd /opt/divoc
git checkout --detach fe3dad7e621ad990dc7b254dcc7589f1dde267e5
docker image tag divoc-rollback-api:fe3dad7e621ad990dc7b254dcc7589f1dde267e5 divoc-prod-divoc-api:latest
docker image tag divoc-rollback-drivers:fe3dad7e621ad990dc7b254dcc7589f1dde267e5 divoc-prod-divoc-drivers:latest
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-build --no-deps divoc-api divoc-drivers
```
