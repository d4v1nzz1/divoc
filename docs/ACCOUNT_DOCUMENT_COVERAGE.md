# Account document coverage and exact invoice links

Local implementation on `feat/account-document-coverage-20261004`, base `1ca7c0f`; API/shared `aaaf4dc`.

## Scope

Account invoice cards expose stored recipient name, responsible client/passenger name, billing scope, passenger subject, references to this account's segments/notes, and the number of other linked accounts. References are deduplicated across invoice lines, services, notes and payment requests. Other accounts' identities/segment details are not returned in this projection.

The account-specific documentary amount is the sum of its stored invoice lines only when the complete line sum equals the invoice amount. No lines, no matching account lines, or a mismatched sum returns null. Legacy links are not enough to infer money. Decimal arithmetic preserves cents. This is documentary attribution, not payment allocation or another account balance.

Draft/cancelled cards explicitly qualify their amounts. Existing account balance and reconciliation indicators remain authoritative. Only existing fiscal roles receive the projection; Coordinator gets no ordinary invoice details. No migrations or financial mutations.

Calendar invoice events now link to `/facturacion?invoice=<id>`. Facturacion opens that exact document independently of list pagination. Closing removes only the invoice parameter; invalid identifiers show a message without issuing a detail request. Missing documents use the existing error/retry panel. Existing route/API roles still apply.

## Validation

- 15 API unit/permission tests: six coverage, two calendar and seven account access.
- 27 isolated PostgreSQL tests: 14 service invoice and 13 historical, including a shared 1044 invoice whose two accounts each display 522 in documentary lines while the unallocated 100 payment retains existing ledger treatment.
- 15 OPS tests; workspace typecheck across 11 packages; Docker API development and OPS builds.
- Six synthetic browser role/width cases covering 16 document states plus exact-document, invalid-ID and missing-document navigation. Shared unallocated balances remain 'Por conciliar'. No writes or JS errors. Initial fixture assertion was corrected to expect that existing reconciliation label rather than a numeric balance.
- 34 existing collection-action scenarios passed against the same built OPS artifact.
- Local Compose preview updated at http://localhost:5198/invoice. Same persistent database copy and authentication settings retained. Live API/browser verified login page, one real account's coverage and exact invoice opening, with no JS errors.
- Lint command exits zero but no package lint scripts exist; no lint analysis was performed.

Evidence: `.logs/document-coverage-browser/`, `.logs/coverage-*.log`, `.logs/account-actions-browser/report.json`, `.logs/local-preview/coverage-verification.json`. Synthetic browser tests and live checks are distinct.

Disposable PostgreSQL/artifact containers removed. The user's preview remains running; shared services were preserved. Full stack, independent review, operator acceptance and production release remain pending. Remaining B5.1/B3.4 scope includes other documentary flows; next bounded unit is B5.3 pending-work guidance. D06 prepaid remainders and D03/D14/D15 are still unresolved.
