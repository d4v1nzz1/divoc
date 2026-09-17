# Quote PDF design

Status: prepared locally; not deployed. SSH to `divoc@5.161.226.173:22` timed out on three attempts. Production was not changed or queried successfully during this task.

Logo follow-up: the user supplied `LOGOS-14.svg`. Template `2026.09.2` includes the original black vector artwork in the header, continuation headers and footer. The supplied SVG is retained unchanged in `apps/divoc-api/src/assets/divoc-logo.svg`; a generated TypeScript asset embeds its paths in the compiled API, so Docker needs no extra asset-copy step or dependency. The prior `2026.09.1` renderer output was compared byte-for-byte against the pre-logo source and is unchanged. The release with the logo is tagged `release-20260917-quote-logo`.

## Scope

- New document template `2026.09.1`: navy header, client/contact cards, service summary, unified route/date/price table, investment beside saved terms and a highlighted total.
- Uses the existing document snapshot without adding fields, changing prices or substituting reference-image policies.
- Preserves the original renderer for previous template versions, including acceptance copies. Existing stored PDFs are not regenerated.
- No schema migration, dependency change or frontend deployment is required. Rebuild and activate only `divoc-api`.
- Comparison: [QUOTE_DESIGN_COMPARISON.md](QUOTE_DESIGN_COMPARISON.md).

## Validation

The release source was checked in an isolated Git worktree, excluding unrelated local edits to the public website and package manifests.

- Frozen, offline dependency installation succeeded.
- Prisma client generation and workspace typechecks passed.
- Full workspace production build passed. Existing frontend chunk-size and module-type warnings remain unrelated to this API-only change.
- API tests: 601 passed, 6 database integration tests skipped by their existing configuration.
- Nine PDF tests cover content, totals, single-sheet documents, pagination, metadata, deterministic output, historical compatibility, missing fields and oversized text.
- PDFs with 1, 3 and 18 services and a deliberately oversized document were rendered locally. Extracted text bounds stayed inside the page; normal and continuation layouts were visually reviewed.
- The example PDF in `deliverables/cotizacion-diseno-vista-previa.pdf` uses fictional test data.
- Logo follow-up: 28 quote renderer/service tests passed; API typecheck and build passed. The supplied and stored SVG hashes match. The preview with the official logo is `deliverables/cotizacion-con-logotipo.pdf` (fictional data). SSH was retried and still timed out.

## Deployment when SSH access is restored

Use the tagged bundle and its SHA-256 sidecar from `deliverables`. Follow `GUIA_TRABAJO_Y_DESPLIEGUE.md`: confirm the server's current commit and clean tracked files, record the rollback SHA, verify the bundle and run the existing database backup (`sh /scripts/backup.sh` in `divoc-backup`) before activating anything.

Fetch and check out the release tag. Export `DIVOC_RELEASE_SHA` from `git rev-parse HEAD`, then build `divoc-api` with the production Compose file and server-owned `.env`. Activate it using `up -d --no-deps divoc-api`. No database migration or configuration change is part of this release.

Verify the API image revision, container health, public API/database health and quote rendering. Do not publish a customer quote merely as a smoke test. Validate with an existing authorized flow or a synthetic snapshot rendered inside the new API image.

Rollback: restore the recorded previous commit, rebuild the API at that commit and recreate only `divoc-api`. Stored quote PDFs and pricing data remain unchanged.
