# Invoice follow-up queue — B5.3

Implemented locally on `feat/invoice-follow-up-queue-20261004`, base `038d172`. API/shared `b20033e`.

## Behavior

GET /api/invoices accepts optional followUp=all|draft|overdue|pending|undated. Existing callers without this parameter keep the original listing. ADMIN/OPS access is unchanged.

The queue reuses the existing read-time document classifier. A RepeatableRead transaction scans batches of 200, classifies at one timestamp, counts categories across the base filters, totals selected issued ordinary/final invoice balances by currency, and only then applies pagination. Each invoice occurs once regardless of its service/account links. Only page rows and aggregate counters are retained in memory. Drafts are documentary work, excluded from receivable totals. Paid/cancelled documents, other fiscal treatments and inconsistent paid states remain available in the ordinary document listing.

Facturacion defaults to the queue. It shows the full selected-filter balance separately from the full-category counts. Rows distinguish document total and pending balance; contextual buttons open the existing exact document editor without executing a financial command. The queue's read-time label takes precedence over an outdated overdue status. Other documents and existing exports remain accessible under 'Todos los documentos'; exports are hidden in queue mode because that report does not implement the new filter.

Responses from superseded requests cannot replace the current filter. Summaries and pagination are hidden while loading or after errors; retry remains available. No migration, date inference, receipt allocation or new financial mutation.

## Verification

- 37 API unit/route cases: 18 invoice service, six role/filter access and 13 document indicators.
- Five PostgreSQL integration tests against 90 existing migrations: 221 stored documents, 214 eligible entries across 11 pages and a 200-row batch boundary. Counts, MXN/USD balances, draft exclusion, obsolete overdue status, base filters, missing pages and immutability verified.
- Initial fixture failures were corrected to satisfy existing RFC/recipient/document constraints. PostgreSQL currently requires dueAt for ordinary invoices; the absent-date path is covered by indicator unit tests and synthetic browser data, without relaxing storage rules.
- 15 OPS tests, workspace typecheck across 11 packages and Docker API development/OPS builds passed. Lint exits zero but packages have no lint scripts.
- Four new synthetic browser cases (ADMIN/OPS, desktop/mobile), including pagination, exact actions, error/retry, obsolete status and out-of-order responses; six document-coverage/navigation regressions on the final OPS image. No unexpected writes or JS errors.
- Live preview http://localhost:5198/facturacion: two distinct pending documents, MXN 1800.00; totals match returned balances. Queue rendering and exact document opening verified via real API/browser without JS errors.

Evidence: .logs/followup-*.log, .logs/followup-browser, .logs/document-coverage-browser and .logs/local-preview/followup-verification.json. Disposable DB/artifact containers removed; user's preview and its persistent data copy retained.

B5.3 remains partial: unbilled closes, advances/reconciliation and other treatments need contextual follow-up. Production-scale performance, full stack, independent review, operator acceptance and release remain pending. D06 prepaid remainder and D03/D14/D15 policies are unchanged.
