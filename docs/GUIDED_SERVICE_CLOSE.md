# Guided service close — B4.1

Branch `feat/guided-service-close-20261004`, base `1b91206`.

The existing close editor now presents three stages: completed work, amounts, and effects/confirmation. The preview remains read-only. Server blocks are displayed before proceeding; old closures and future cancellations are identified separately. Existing quote, consolidation, global-extra/discount, currency, operational, and direct-payment rules are unchanged.

The additive optional `totals.newCharges` is calculated with Decimal from rows selected for new closure, distinct from the cumulative selected cut. Existing formulas and closure commands are unchanged. An older API response without this projection cannot proceed to confirmation; it does not trigger a client-side substitute calculation. Unquoted historical accounts remain read-only with a document/closure breakdown.

Final review holds an immutable view. The submitted expectedVersion is the reviewed version even if a background invalidation changes the query cache. Returning to amounts or refreshing discards review and direct-payment acknowledgment. A conflict requires another review of all stages. Direct collection requires explicit acknowledgment and displays the affected rows and their payment methods.

For an uncertain result (network/server failure or HTTP 408), the mounted editor retains the exact validated command, including requestId and expectedVersion. Only retry of that command is allowed while uncertain. Server replay checks its audit record before preview version validation. This editor recovery is in memory; it does not claim persistence after reload or a closed browser. Database closure invariants remain authoritative.

After acknowledged save, refresh failures are treated as read failures. Account owns a persistent notice outside the editor, so a failed detail refresh cannot hide the fact that the close already succeeded. A refresh does not post another close.

Verification covers existing serializable transaction locks, version checks, replay, direct acknowledgment, concurrent submissions, advances, partial/early close, protected global allocations and rollback on isolated PostgreSQL. Browser coverage includes partial, early, direct, lost response, conflict, failed refresh, blocked and unquoted flows for three roles and two widths. Historical read-only regression and live preview checks use no local business writes. Final counts and evidence are recorded in the progress tracker and root report.

Operator acceptance, remaining B2.5 independent review, B4.2 global allocation, D06 remainder policy and D03/D14/D15 remain pending. No production rollout.
