# Unbilled collections in Account and calendars

Implemented locally on `feat/unbilled-account-collections-20261004`, base `e2f30ca`. API/shared commit `febe1b9`.

## Behavior and boundary

`getUnbilledCollections` is the shared read model for Account, the ranged CxC feed and the upcoming-collections table. It returns positive outstanding amounts from stored charges minus their existing payment applications. An ordinary/final emitted, overdue or paid invoice represents its linked portion; drafts and cancelled documents do not hide the charge. Legacy closes without allocations use their stored total and invoice link. No mutation, migration, redistribution of receipts or inferred payment date.

Account exposes stored `scheduledCollectionAt` including null, itinerary/service identity, amount and read-time overdue/pending/undated indicator. It excludes archived/draft reservations and merged itineraries. The upcoming table applies its 20-row limit after removing zero balances or portions represented by invoices. The reader fetches batches of 200; large volumes still require scan/performance review before release.

OPS adds the unbilled-close panel, links dated rows to the business calendar at their Ciudad Juarez date, and links CxC events/table rows to the exact account. A missing date stays explicit and has no calendar link. These amounts are already included in the account balance and are not added again. Existing fiscal visibility and payment commands are preserved.

## Verification

- 28 API unit/permission tests: 14 reader, 5 today, 2 calendar, 7 account-route.
- 45 PostgreSQL cases: 14 service invoice + 18 regularization passed in the initial run; 13 historical cases passed after correcting the new test's assumption about an existing explicit payment application. Historical receipts are allocated sequentially by existing intake; this change does not redistribute them.
- Integration example: close 1160, recorded payment 290 to one passenger. Draft keeps 870 in CxC; emitting the paid passenger's 580 document shows invoice balance 290 plus unbilled 580. Cancellation restores 870; removing the stored date leaves the row undated and outside the dated calendar.
- 15 OPS tests; workspace typecheck (11 packages); Docker API development and OPS builds.
- 24 new synthetic browser cases: 3 roles, 2 widths, 4 states (draft, partial, undated, covered). Account/calendar round-trip, fixed business date under Asia/Tokyo browser timezone, stable account balance, no writes, no JS errors, no document-wide horizontal overflow.
- 34 existing collection-action browser scenarios passed against the same OPS artifact.
- Isolated Compose API/OPS/PostgreSQL: health and /invoice 200, unauthenticated account 401, eight real collection rows matched across Account/calendar. Existing 90 migrations applied to disposable PG. Own containers, volume and network removed; shared services preserved.
- `pnpm lint` exits successfully but packages have no lint script; no static lint analysis occurred.

Logs/screenshots: `.logs/unbilled-*`, `.logs/unbilled-browser/`, and `.logs/account-actions-browser/report.json`. Browser responses are synthetic; API/PG verification is separate. Full stack, independent review, operator acceptance and release remain pending.

## Remaining scope

B3.3/B3.4/B5.2 remain partial: complete document coverage and navigation, then review financial/report consistency. Inconsistent legacy payment/charge data requires reviewed reconciliation. No fiscal/tip policy or prepaid-remainder deadline is inferred (D03/D14/D15 and remaining D06).
