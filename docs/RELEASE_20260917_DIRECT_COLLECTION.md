# Direct collection timing

Release: `release-20260917-direct-collection`. Status: validated locally; deployment pending.

Ops can choose **Tramo x Tramo** or **Todo al Final** after selecting Cobro Directo. The choice belongs to the whole itinerary and appears in the multi-segment reservation edit modal. Existing services default to collection per segment. Scheme changes are audited and allowed before assignment only.

In Todo al Final, initial and intermediate segments complete operationally without a Service or Payment. The last active segment shows the combined collection, with per-segment waiting time, night charges, VAT and contract terms. Distinct authorized payment methods are broken down in the collection screen. Each segment retains its own financial close, passenger allocations and immutable payment, committed together. The final collection is protected by an itinerary lock and unique service/payment relations. Earlier segments must be completed; cancelled, no-show, merged and archived segments are excluded. If the original last segment is cancelled after earlier completion, the last remaining segment can collect from its completed trip screen.

Validation:

- Full API suite: 613 tests passed; existing opt-in database suites skipped in the default run.
- Dedicated migrated local PostgreSQL test: three segments, intermediate completion without payments, rejection of early/per-segment collection, concurrent final confirmation, per-segment totals and idempotent retry passed.
- Desktop Ops and mobile Drivers browser checks with synthetic API fixtures: selector visibility, modal save/reload, intermediate completion button and aggregate final collection passed.
- Full workspace typecheck and build passed. After review adjustments, 83 targeted regression tests and the real PostgreSQL concurrency test passed again; affected application builds were repeated.
- `pnpm lint` has no workspace lint scripts configured.

Deployment:

- Additive migration `20260918010000_direct_collection_mode` adds the enum and itinerary column with `per_segment` default. No existing row changes its behavior.
- Rebuild/activate `divoc-api`, `divoc-migrate`, `divoc-ops` and `divoc-drivers` from the verified release bundle. Back up the database first and require migration exit 0.
- Previous deployed SHA observed before deployment: `2868046fa17929cd4440a987f8baafbac6e71b53`.
- Pre-deployment backup completed: `/backups/divoc_20260917_162018.sql.gz` (2.4 MB, server-local). The mounted script requires `sh /scripts/backup.sh` because it is not executable directly.
- Verify API/database health, the running image revision and public portal HTTP responses. Browser verification uses synthetic API fixtures and does not mutate customer services.
- Rollback: restore the recorded previous commit and its application images; keep the additive column. If Todo al Final services have already been created or edited, pause those services and reconcile their collection scheme before using the older driver flow, which cannot honor deferred collection.
