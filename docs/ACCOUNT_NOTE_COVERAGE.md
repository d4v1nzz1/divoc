# Account note coverage — B5.1

Branch `feat/account-note-coverage-20261004`, base `8020126`. API/shared: `9723534`.

## Read projection

ServiceNoteLineView exposes its existing passengerChargeId. Fiscal account documents expose unique passengerChargeIds limited to that account's lines. Existing direct note IDs and note folios remain valid documentary evidence. No migration, new permission or financial command is introduced.

A note links to a document only through a direct stored reference or matching charge IDs. Sharing a segment, recipient or amount proves no relationship. Partial matches show the number of unique common charges, not a fiscal coverage percentage or paid amount. Draft and cancelled documents retain their states. Lost legacy references cannot be reconstructed and are not inferred.

## Operator view

Account → Notas renders its own history independently of editable billing allocations. It shows stored recipient, passenger/scope, issuer, issue date, version, totals, concepts, segment lines and cancellation history. Missing fields remain unidentified. The note has no independent collection-responsible field; neither its recipient nor its account client is substituted as payer.

Foráneo pricing uses the existing detail component, once per segment, explicitly as a whole-segment reference that is not added to the note total. Monetary snapshots are never recalculated from current conditions. Note totals, invoice totals and payments are not added together.

ADMIN/OPS can open the exact related invoice through the existing account editor. Coordinación sees note history without fiscal projections. Existing PDF and reason-required cancellation actions are preserved. Other PassengerBillingPanel callers retain their previous history; Account suppresses it to avoid duplicate lists.

## Verification

- 23 API/service/permission tests and 20 OPS tests passed, including five tests of direct, partial, duplicate, cancelled and absent relationship evidence.
- One PostgreSQL integration test passed on a disposable database with all 90 migrations: issue note with two charges, rename client, draft invoice covering one charge, restricted projection, invoice/note cancellation, retained recipient/amount and no receipt or financial close mutation.
- Twelve browser scenarios passed against the final OPS image: six note cases and six document coverage regressions. All three roles at desktop/mobile widths cover notes without editable allocations, missing legacy fields, partial/direct/cancelled documents, the stored Foráneo reference, exact document navigation and rejection of same-segment-only matches. No JavaScript errors or writes occurred.
- Typechecking passed across 11 workspace packages. API development and OPS Docker images built successfully. Lint ran but no package provides a lint script. The five link tests passed again after completing the typed invoice fixture.
- Persistent localhost was updated without resetting data. Thirty accounts containing nine notes passed projection checks; the real Notes tab rendered successfully. Disposable test resources were removed.

Final typecheck, image, browser and localhost results are recorded in the progress tracker and root implementation report. Local delivery is separate from operator acceptance and production deployment. D06 remaining advance deadline and accounting policies D03/D14/D15 remain unresolved.
