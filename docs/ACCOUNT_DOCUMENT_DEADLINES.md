# Account document deadlines (B3.3 / B5.1)

Bounded read-only increment: account invoice summaries now include stored issue
and due dates, document type, purpose and a server-computed collection indicator.
The indicator concerns the entire document, including shared invoices; it never
changes or adds to the account's balance.

Cancelled and draft documents are identified first. Only emitted/overdue/paid
standard or final invoices get ordinary collection indicators: covered amount,
missing due date, past deadline or pending deadline. Exact equality with the
deadline is not past due. A contradictory paid status with outstanding amount
requires document review. Special-purpose documents retain their own workflow.
No date is inferred from client credit days, issuance or service execution.

ADMIN/OPS see dates and indicators in both Overview and Invoices/payments.
Dates include year and Ciudad Juarez time independent of browser timezone.
Draft review opens the existing exact document in the account dialog. Existing
collection/reconciliation commands and recovery paths remain unchanged.
Coordination still receives no ordinary invoice list.

No migration, ledger mutation, maturity reset, cancellation or fiscal-policy
change. Unbilled close deadlines, calendar links and broader documentary coverage
remain later units. Local verification completed; no deployment.

Local verification completed: workspace typecheck (11 packages), Docker OPS
build, 15 OPS tests, 13 indicator tests, 7 route tests and 14 PostgreSQL integration
tests passed. Six new browser combinations verify 32 document states plus role
restrictions, mobile/desktop layouts, exact-document navigation and Juarez dates
from a Tokyo browser. All 34 account payment/reconciliation regression cases
passed on final Docker OPS artifacts (40 browser cases total; API is synthetic).
Screenshots inspected. Real isolated API returned document metadata for a shared
invoice in two accounts; health and OPS HTTP 200, anonymous API 401.
API development and OPS images built and ran in isolated Compose with a dedicated
PostgreSQL database (90 migrations). Disposable resources removed; shared
containers untouched. No lint analysis (no package scripts), full-stack check,
independent review, operator acceptance or deployment. API commit: 2a882c8.
