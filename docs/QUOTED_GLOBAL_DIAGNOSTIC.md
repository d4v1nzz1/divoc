# B4.2 — Accepted global concepts in guided close

Branch `feat/quoted-global-diagnostic-20261004`, base `0e1e894`.

The first step of guided close now displays positive tolls, floor fee, pets,
additional purchases and the accepted discount from the accepted quote snapshot.
Each value retains its concept and quote currency; the discount is displayed as
a deduction. These are quote reference amounts, never new charges or an extra
balance. Existing closes are explicitly not proof of a concept's allocation.

The additive optional `quotedGlobalConcepts` projection contains `status` and
`items`. Status distinguishes readable data, an absent breakdown, and malformed
or contradictory amounts. Each item has a stable code and a normalized decimal
string, or null when it cannot be verified. Missing fields are not a certification
that an older document had no global concepts. The UI does not calculate totals,
percentages, distribution or outstanding global balances.

The reader accepts frozen decimal strings and legacy numeric values, with at
most two decimal places and nonnegative values. It reads `totals.discount` when
no breakdown discount is available. A stored percentage without its accepted
amount is not recalculated. Conflicting aggregate and breakdown discounts are
marked invalid instead of choosing one. Invalid values never become zero.

Pending new closes stay blocked when positive globals are found. Explicit legacy
discounts now receive the same protection. Malformed recorded globals return a
diagnostic and a validation block rather than causing a Decimal conversion error.
An absent breakdown alone preserves prior closure eligibility; the diagnostic
does not certify legacy pricing or extend this unit to complete quote validation.
With no new closes, this unit adds no global-related block to a cancellation-only
action. Existing operational and financial restrictions still apply.

The prior instruction to distribute via individual closes was removed: ordinary
fare adjustments cannot faithfully represent discounts after service/night.
The UI says allocation is not yet available here and points to the accepted
document when its amounts need review. It offers no allocation button or invented
workaround. G01/G02 were unresolved at delivery and subsequently confirmed by
Daniel on 2026-10-04; see CONFIRMED_GLOBAL_ALLOCATION_RULES.md. Allocation remains
unimplemented and accounting policies remain unresolved.

No mutation endpoint, schema migration, new payment, fiscal classification or
historical backfill is introduced. The diagnostic participates in the existing
preview version. Close commands, server-side version checks, serializable writes
and exact replay stay unchanged.

Verification: pure reader cases, quote/close characterization, API role/schema
regression, PostgreSQL blocked-close/no-write assertions, and guided browser
flows for three roles at desktop/mobile widths. Final results and local preview
evidence are recorded in the progress tracker and root implementation report.
