# Account detail snapshot — B5.2

Branch `feat/account-detail-snapshot-20261004`, base `e71af11`.

Account detail now reads eligibility, itinerary, reservations, waiting estimates, passengers, notes, billing allocations, quote/change detection, terms, advances, fiscal documents, history and unbilled closes through one RepeatableRead transaction. Read helpers accept an optional database client, preserving default behavior for their other callers. Every nested reader receives the account transaction, including waiting tariffs and quote terms.

The response also includes `overview`, the existing service-invoice preview with mode partial and tipPercent 0, calculated in that transaction. The standalone preview endpoint retains its own transaction for the close editor. No calculation formula, money movement, permission, deadline or historical snapshot is changed.

The Account overview renders that returned object. It no longer issues a separate preview POST or combines an independently cached balance with current documents. Updating Account first invalidates the imperative API cache for account paths, then refetches screen queries. Browser validation found that otherwise a manual refresh could reuse a response for 30 seconds. Failed refreshes keep the existing account error/retry behavior. The additive overview field is optional in the shared type for older consumers; if absent, the new screen shows an unavailable-summary message without inventing amounts or falling back to another request. Other editor previews remain independent, validated commands recheck state before saving.

## Verification

The concurrency test uses two PostgreSQL connections. After the account's first real read establishes its snapshot, a barrier holds it while a second connection commits a combined change to invoice state, note cancellation, itinerary/passenger names, billing allocations, quote version, waiting rate/marks and an advance receipt. The paused full response, including financial overview, must equal its pre-change baseline. The next request must show the new coherent state. Both fiscal visibility modes are tested. Instrumentation also rejects any nested reader escaping to the global Prisma client. Unknown accounts return 404 and release the transaction.

Historical-intake regression covers partial payments, invoicing, cancellation, unquoted accounts and rollback. Reader unit tests cover notes, allocations, quotes, itineraries, advances and route permissions. Browser coverage includes desktop/mobile, three roles, eight account scenarios, navigation, loading, failed refresh/retry, missing overview, and a conflicting standalone preview response that must never be requested by the overview.

Final counts, Docker and localhost evidence are recorded in the progress tracker and root implementation report. This guarantees consistency within a response, not simultaneous freshness across separate HTTP requests, tabs or users. Costs remain a separately labelled read, and close/payment editors retain their existing fresh-state validation. Operator acceptance and production release remain pending.
