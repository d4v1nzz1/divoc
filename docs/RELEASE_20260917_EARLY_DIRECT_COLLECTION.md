# Early closure of deferred direct collection

Release: `release-20260917-early-direct-collection`. Status: local verification complete; deployment pending.

Drivers can end a Todo al Final itinerary at the current completed journey using **Finalizar servicio y cobrar**. The read-only preview lists the quoted fare and WT for each performed segment and identifies the later segments to cancel. A reason and acknowledgement are required before **Confirmar cierre y cobro**. Opening the preview or going back makes no changes.

Confirmation uses the existing itinerary lock and a single transaction: each performed segment receives its financial close/payment with its own quote, WT, contract, tax and payment method; the remaining unstarted segments are cancelled with a reason, events and audit trail. Started/financially closed later segments or incomplete earlier segments block closure. Conditional writes protect cancellation from concurrent operational starts or assignments. Financial write failure rolls back all cancellations. Retries and simultaneous confirmation cannot create duplicate payments.

Validation:

- Frozen dependency install and full workspace typecheck passed.
- Default API suite: 614 passed; 11 opt-in database tests skipped as configured.
- Dedicated migrated local PostgreSQL: five tests passed, including the existing final-collection scenario and four early-closure tests. The six-leg case collects only legs 1–3: quotes 300 + WT 150 = subtotal 450; total 522 with standard VAT and no tip. Legs 4–6 have no services/payments. Covers read-only preview, ownership, prior/future state restrictions, concurrent confirmation, retries and actual database failure rollback.
- Full workspace build passed. Mobile browser verification passed with synthetic API fixtures: read-only preview/back, correct segment and WT breakdown, future cancellation list, required reason/acknowledgement, percentage collection, blocked future segment, completed-segment recovery and normal final collection. Screenshot reviewed at 390 px.
- No schema migration or new dependencies. No workspace lint scripts are configured.

Deployment plan:

- Previous production SHA: `fe3dad7e621ad990dc7b254dcc7589f1dde267e5`.
- Back up PostgreSQL with `docker compose --env-file .env -f docker-compose.prod.yml exec -T divoc-backup sh /scripts/backup.sh` and retain current API/Drivers image IDs under rollback tags.
- Verify the release bundle SHA-256 and exact commit, build API and Drivers before restarting either container, then activate only these two services. Existing database migrations remain unchanged.
- Verify API/database health, exact API image revision, all five canonical portal responses and Drivers mobile flow with intercepted synthetic API fixtures. No customer data is created for browser verification.
- Rollback: restore the previous Git SHA and saved API/Drivers images, then recreate only those services with `--no-build --no-deps`. No database rollback is needed: completed/cancelled records and financial closes use the existing schema and remain readable by the previous release.
