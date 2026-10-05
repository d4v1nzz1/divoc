# B4.2.c — Accepted quote allocation preview

Branch `feat/accepted-allocation-preview-20261004`, base `e1cc92c`.

ServiceInvoiceView now includes optional quoteAllocation: available with a full
ordinary allocation plan, or unavailable with an explanatory reason. No accepted
quote yields null. The existing accepted quote and its lines are read inside the
same preview transaction; the proposal participates in the preview version.

The adapter validates a quote-document.v1 snapshot, ordinary-quote.v2 breakdown,
accepted DB status and MXN currency. It matches document ID/folio/version and
subtotal/discount/IVA rate and amount/total to the accepted record and breakdown. Every persisted quote
line must match its document line by original sequence, folio, amount, unit price,
category and schedule. Counts and sequences must be unique; all lines must retain
reservation bindings. The kernel checks unique reservation IDs and reconciles the
complete monetary calculation. A partial subset is never used as the denominator.

Dates, tariff and categories come from the immutable quote/document, never from
current reservations or client pricing. Archived/cancelled lines are not silently
removed from the quote plan. This proposal represents the original quotation,
not the amount now chargeable or proof of prior allocation/consumption.

Current v1 documents preserve aggregate quoted waiting, but not a reliable cost
per line. This adapter supports zero quoted waiting (all nonnegative line costs
then equal zero). Positive quoted waiting returns unavailable; it is not divided
by hours, inferred from current events, or repriced with current waiting tariffs.
Future support requires frozen per-line evidence and compatibility checks.

No structured destination evidence for whole-concept extras is consumed here.
The UI explicitly labels the proportional distribution as a proposal for general
extras; express destinations and conditional discounts need review before any
application. Free text is not interpreted as an assignment or condition.

OPS displays the proposal in Realizado under a collapsible per-line breakdown:
tariff, waiting, each extra, service, night, discount, taxable base, VAT and total.
It identifies the whole quoted scope and existing/current/future or inactive rows
without adding the proposal to current debt or replacing the close preview amounts.
Unavailable data shows the reason without rendering invented zero amounts.
No allocation-save action is added, and the server's global close blocks remain.

Existing roles, close commands, accepted document/PDF snapshots and monetary
formulas are unchanged. No migration or backfill. Unexpected programming errors
are not swallowed; validated incompatibilities and kernel 422 errors become an
unavailable proposal. Legacy quote reads keep working without a compatible plan.

Verification includes adapter unit tests, kernel/reader/pricing/permissions
regressions, real publication and acceptance on isolated PostgreSQL, immutable
proposal after current client/waiting changes and archival, and blocked close with
no service writes. Browser covers available/unavailable proposals at desktop and
mobile for three roles, plus the existing guided-close cases. Final counts and
live data coverage are recorded in the progress tracker and root report.

Remaining: snapshot evidence for positive waiting, explicit destinations and
conditions; realized deviations and eligibility; reviewed allocation persistence,
transactional consumption/idempotency and competition with individual closes;
editable review and integrated document/payment reconciliation. G01/G02 remain
confirmed. A visible proposal does not enable global allocation closure.
