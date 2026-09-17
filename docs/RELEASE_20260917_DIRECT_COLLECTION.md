# Direct collection timing

Release: `release-20260917-direct-collection`. Status: deployed and verified on Hetzner, 2026-09-17 at 22:25 UTC.

- Deployed commit: `fe3dad7e621ad990dc7b254dcc7589f1dde267e5`.
- Bundle SHA-256: `00312e50197182a0b2f6f5b71aec1e0a45f10797042d255d28eed65a85822891`.
- API, Ops and Drivers rebuilt and activated. Migration completed with exit 0; PostgreSQL is healthy.
- API health returned `status: ok`, `db: ok`; all five canonical public portals returned HTTP 200. No API error-level log lines after activation.
- Production Prisma query confirmed all 63 existing itineraries retain `per_segment`.
- Browser verification against production assets passed for new-reservation selection, modal save/reload, intermediate completion and final aggregate collection, using intercepted synthetic API fixtures; no customer reservations or payments were created for verification.
- The optional plural passenger alias `pasajeros.cdivoc.com` still has no DNS resolution; the canonical `pasajero.cdivoc.com` responds 200. No DNS changes were part of this release.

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
- Previous application images were retained under `divoc-rollback-api`, `divoc-rollback-ops` and `divoc-rollback-drivers`, tagged with the previous SHA.
- Previous deployed SHA observed before deployment: `2868046fa17929cd4440a987f8baafbac6e71b53`.
- Pre-deployment backup completed: `/backups/divoc_20260917_162018.sql.gz` (2.4 MB, server-local). The mounted script requires `sh /scripts/backup.sh` because it is not executable directly.
- Verify API/database health, the running image revision and public portal HTTP responses. Browser verification uses synthetic API fixtures and does not mutate customer services.
- Rollback: restore the recorded previous commit and its application images; keep the additive column. If Todo al Final services have already been created or edited, pause those services and reconcile their collection scheme before using the older driver flow, which cannot honor deferred collection.
