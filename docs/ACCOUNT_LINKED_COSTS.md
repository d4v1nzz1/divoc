# Linked costs — B5.4

Branch `feat/account-linked-costs-20261004`, base `972913e`. API/shared: `db468a7`.

## Available attribution

| Source | Existing link | Treatment in Account |
|---|---|---|
| FuelLog | Legacy reservation pointer; FuelLogService links from Rendimiento | Show one purchase with its own account's visible segments. Deduplicate both link mechanisms. |
| VehicleExpense / PatrimonialRecord | Vehicle or asset record | No service allocation; excluded. |
| AccountingEntry | Optional vehicle/driver | No account/segment allocation; excluded, including manual commission entries. |
| TipSettlement | Financial close | Evidence of a tip delivery, excluded from this cost subtotal. No fiscal/payout policy change. |
| Commission report | Close snapshots and receipts | Recognized commission does not prove a payout; excluded. |
| Foráneo pricing / quote breakdown | Price calculations | Customer pricing does not prove an actual DIVOC expense; excluded. |

## Read model and UI

`GET /api/invoice-accounts/:id/costs?page=1&limit=20` uses the same account eligibility and existing fuel permissions (ADMIN/OPS/Coordinación). It scans linked fuel purchases in batches of 200 within RepeatableRead, computes complete totals and distinct segment coverage, and returns a bounded page. No migration or mutation is introduced.

The subtotal describes recorded purchases linked **only** to visible segments of this account. If any explicit link points elsewhere, including an archived/draft segment, the purchase is shown as shared and its complete reference amount is excluded from the subtotal. Links never create an automatic allocation. Both complete and needs_review records keep their recorded purchase amount; pending review counts and labels are explicit.

Costos vinculados is a separate account tab. It shows purchase date, vehicle, liters, current-account segments and full-result coverage. Missing records mean missing evidence, not zero cost. Cancelled/no-show/merged segments retain their purchases. Shared records, exclusions, and the distinction between a fuel purchase and consumption are explicit. No margin is computed and the customer balance is unchanged.

The component owns the query cache and uses an authenticated direct read, avoiding a second cache that would prevent manual refresh from reaching the server. Stale pages refetch; a reduced record count returns the list to its valid last page.

## Verification

API permission/filter tests cover all six authorization cases. PostgreSQL cases cover unquoted historical accounts, legacy and performance links, double references, shared accounts, hidden segments, unrelated purchases on the same vehicle, cancellation, decimal totals, page and 200-record boundaries, empty results, ineligible accounts, and no new financial movements. Browser scenarios cover three roles at desktop/mobile widths, pagination, shared/pending records, loading/error/retry, and recovery to page 1 after records disappear.

Final results, image versions, live preview checks and evidence are recorded in the progress tracker and root implementation report. Local implementation does not imply full cost allocation, a complete profit margin, operator acceptance or production deployment.

29 API/DB/OPS tests passed (9 unit/permission, 5 PostgreSQL, 15 OPS). PostgreSQL used a disposable database with all 90 migrations; the 201-purchase case crosses the scan boundary. Workspace typechecking passed across 11 packages. The first typecheck found a missing modality in a new driver fixture; that fixture was corrected. Lint ran successfully but the workspace has no lint scripts.
