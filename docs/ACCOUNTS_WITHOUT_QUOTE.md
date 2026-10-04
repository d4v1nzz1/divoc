# Accounts without an accepted quote (D11)

Scope: expose existing financial accounts through the same itinerary identity.
An unmerged itinerary qualifies when it has an accepted quote or at least one
stored Service linked to a non-archived, non-draft reservation. Historical,
regularized and ordinary legacy closes qualify; unaccepted designs alone do not.
List, detail and client picker use the same admission predicate.

Without an accepted quote, quoted and quoteFolio are null, never zero.
The listing date is the earliest stored Service.createdAt (capture of a financial
close), explicitly distinguished from first quote acceptance. This is only a
filter/sort date; execution, receipts and collection deadlines remain untouched.
An accepted quote without an acceptance date still has no listing date.
Existing financial closes are denominated in MXN when there is no accepted quote.

The account reads existing charges and payments. It creates no ledger, quotation,
receipt, close or backfill. Existing close guards remain mandatory. The UI exposes
stored closes without showing a new-close form when there is no accepted quote.
Existing document/payment endpoints and role checks continue to control writes.

Local implementation complete; deployment remains pending.

Verification completed locally on 2026-10-04: 11-package typecheck, OPS build,
44 PostgreSQL integration tests plus 7 route tests, 15 OPS tests, and 66 browser
scenarios (18 new, 48 overview regression) on final Docker OPS artifacts passed.
Browser API responses are synthetic. Separately, the real isolated API returned
matching list/preview balances for four unquoted accounts and rejected anonymous
access. API development and OPS images built; isolated Compose smoke passed.
No lint analysis (no package scripts), full-stack check, independent review,
human acceptance or deployment. Disposable containers/network/volume removed.
API/shared commit: 4ad4db8; OPS delivered separately on this branch.
