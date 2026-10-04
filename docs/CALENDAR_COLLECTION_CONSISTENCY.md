# Collection consistency — B5.2

Branch `feat/calendar-collection-consistency-20261004`, base `c4534a9`.

## Calendar read model

The calendar reads invoices, unbilled closes, reservations and maintenance events in one RepeatableRead transaction. Invoice emission moves an amount from a close to its document; separate snapshots could otherwise omit or duplicate that portion. The shared unbilled reader receives the same transaction client.

Invoice events use Decimal subtraction and appear only for positive outstanding amounts. Counts describe visible events. Follow-up status uses the same stored-deadline classifier as Account; a persisted overdue/emitted state does not override the current date. No persisted status or deadline is rewritten. The document currency is projected and displayed; financial closes remain MXN. There is no combined total across currencies.

Drafts and cancelled invoices remain outside invoice events, leaving uncovered charge balances with their closes. A shared invoice appears once for its entire document balance. Its account-level portions must not be added again. An undated close remains visible in Account and outside the dated calendar; new invoices still require an explicit document deadline.

## Replacement invoice correction

Integration testing found a mismatch after a reviewed partial receipt, cancellation and replacement: Account retained the explicit charge application, but the new invoice recognized only advance/historical applications. Example: close 1160, historical receipt 290 and reviewed invoice receipt 145 left Account at 725 while the replacement document/calendar showed 870.

New granular invoices now also recognize invoice-kind applications whose source invoice is cancelled and whose passengerChargeId is explicitly among the selected charges. Per-charge totals are capped by the existing charge amount. The original receipt, payment application and cancelled document remain unchanged; there is no new receipt, reassignment or inferred proportional split. Existing advance linking and standard/final purpose rules are preserved. The corrected replacement balance is 725 and can be settled through the existing reviewed-payment flow.

This is not a backfill of previously issued replacement documents. Receipts without explicit charge destinations, refunds and inconsistent legacy balances retain their existing reconciliation requirements. No new fiscal or commission-recognition policy is introduced.

## Verification and limits

The PostgreSQL lifecycle compares Account list, Account preview, unbilled detail, scheduled CxC and calendar through draft, partial emission, reviewed payment, cancellation, replacement and full settlement. Another case checks one invoice shared by two accounts, proportional applications already reviewed by the existing command, and unchanged applications after cancellation. Undated debt tests preserve null and reject invoicing without an explicit date. Existing historical-intake regression also verifies atomic rollback.

Calendar unit tests cover transaction propagation, all four source types, filtering/counts, exact cents, zero/negative balances, currencies and stale document statuses. Browser regression checks three roles, desktop/mobile, Account/calendar round trips and business dates under an Asia/Tokyo browser timezone; MXN/USD remain distinct.

Final counts and artifact/live verification are recorded in the progress tracker and the root report. B5.2 remains partial: the aggregate Account detail still composes independent reads and requires a subsequent consistency unit. Separate HTTP requests are not a single financial snapshot. Operator acceptance and production release remain pending.
