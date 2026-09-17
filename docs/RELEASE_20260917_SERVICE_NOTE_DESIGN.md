# Service-note PDF design

Status: prepared locally, not deployed. SSH to `divoc@5.161.226.173:22` timed out again; production was not changed.

The user clarified that “invoice” means the service note. Template `2026.09.2` applies the quote document's navy/light-blue styling and the supplied vector logo to the existing service-note PDF export.

## Behavior

- Logo in the first-page header, continuation headers and numbered footer.
- Folio, version, issue date and document status at the top; recipient and service-scope cards below.
- A unified table displays saved segment/passenger routes, dates, terminal status, waiting cost, adjustments, fare, VAT and total.
- Reconciliation and charge composition follow the table. The saved closing total is highlighted; no financial values are recalculated.
- Long recipient names and routes paginate without truncation. Same-segment passenger routes remain matched by segment, folio and passenger.
- The existing closing traceability and document disclaimer remain. Quote-specific terms, validity and contact fields are not added.
- The export route, permissions, database records and XLSX dataset are unchanged. Newly downloaded service-note PDFs use the updated presentation; existing downloaded files are not modified.

## Validation

- 22 tests passed across the renderer, service-note service, export dataset and export routes.
- Coverage includes normal single-sheet notes, long notes, cancelled status, negative adjustments, passenger-specific routes and oversized recipient/route text.
- API typecheck and build passed.
- PDFs with 1, 3 and 15 segments plus an oversized example were generated. Text bounds were checked on every page; the regular layout and continuation page were visually reviewed.
- `deliverables/nota-de-servicio-diseno.pdf` contains fictional test data.

## Deployment

Release tag: `release-20260917-service-note-design`. The bundle includes the preceding quote design and logo changes. No dependency, schema or Docker configuration changes are required; only the API needs rebuilding.

Once SSH responds, follow `GUIA_TRABAJO_Y_DESPLIEGUE.md`: verify the release bundle and clean server checkout, record the previous SHA, and complete the existing database backup before switching commits. Build with `DIVOC_RELEASE_SHA` set to the release commit and activate only `divoc-api` using the production Compose file and server-owned `.env`.

Verify the running image revision, API/database health and a synthetic note render. Do not close a real service or issue a customer document solely as a smoke test. Roll back by restoring the recorded previous commit and rebuilding/recreating only the API.
