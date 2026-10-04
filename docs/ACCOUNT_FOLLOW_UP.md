# Account follow-up — B5.3

Branch: `feat/account-follow-up-20261004`, base `4373e65`. API/shared: `aed7108`.

## Behavior

- Facturación links to `/invoice?view=unbilled` and `/invoice?view=reconciliation`.
- Unbilled filters accounts containing closes with an unpaid portion outside emitted ordinary/final invoices. Drafts preserve the pending item. Fully covered, paid or ineligible closes are excluded by the existing shared reader.
- Counts use all matching accounts before pagination. An account appears once, even with several pending reasons. Monetary summaries continue to describe the entire account, including its invoiced portion, separated by currency. They are not a second receivable ledger or an unbilled-only subtotal.
- Reconciliation actions distinguish unapplied advances from shared invoice receipts. The former opens Anticipos; the latter opens Facturas y pagos for ADMIN/OPS, or Resumen for Coordinación. Unbilled closes open their account summary, with each close's amount and stored deadline.
- Explicit view links start with clean filters. Returning from an account retains the current list filters. Desktop and mobile expose independent action buttons. Loading and errors hide prior amounts and results.

## Implementation and invariants

`getUnbilledCollections` accepts an account batch and a transaction client. The account list uses this reader in its existing RepeatableRead transaction, so pending counts and balances share a snapshot. It adds only `unbilledCloses` and the `unbilled` view; stored amounts, dates, payment allocations, permissions and fiscal rules are unchanged. No migration is needed.

The reconciliation view continues to show amounts based on attributable payments. Unassigned shared receipts can reduce those balances after reconciliation; the interface says to confirm their application before collecting. No automatic proportional redistribution is performed.

## Verification

- 24 API unit/permission tests, including batching over 202 accounts, full-result currency summaries and transaction reuse.
- 27 PostgreSQL integration tests after all 90 migrations on a disposable local database. Invoice lifecycle coverage includes draft, partial emission, cancellation, missing close deadline and full documentary coverage, while the account retains its actual debt.
- Initial concurrent integration execution interfered with global fixture counts and serializable transactions. Suites passed sequentially. The new undated-close fixture also required the existing explicit document deadline reason; only the fixture was corrected.
- 15 OPS tests; workspace typecheck (11 packages) and a subsequent API typecheck passed. `pnpm lint` exits successfully but no package defines a lint script.
- Docker API development and OPS builds passed. Six new browser scenarios cover ADMIN/OPS/Coordinación at 1440 and 390 pixels, exact account/section navigation, filters after return, error/retry and no writes/JS errors. Four documentary-queue and six coverage scenarios passed as regressions.
- Final preview and evidence status is recorded in the progress tracker and root implementation report.

## Remaining scope

B5.3 is implemented locally for documentary pending items, unbilled closes and the two existing reconciliation reasons. Operator acceptance and integrated B5.1/B5.2 review remain. This does not resolve all payment applications, independent receipt intake, inconsistent legacy charges, D06 prepaid remainder terms, or accounting's tip/commission policy. Production deployment and full-stack release validation remain separate.
