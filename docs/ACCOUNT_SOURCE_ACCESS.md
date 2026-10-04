# Account access from quotations and reservations — B3.4

Branch `feat/account-source-access-20261004`, base `f660c65`.

`GET /api/invoice-accounts/:id/access` returns only `{ accountId: string | null }`. It reuses the exact list/detail eligibility predicate: an unmerged itinerary with an accepted quote or a financial close on an active non-draft reservation. Unknown and ineligible IDs return null; invalid IDs return 400. ADMIN, OPS and Coordinación retain the same permissions as Account. No money is calculated or written.

Modern quotations, legacy quotations and reservation detail now offer Account access. The lookup uses the itinerary ID, not the quote-version or segment ID, and bypasses the imperative API cache. Its query belongs to the itinerary invalidation topic so acceptance and financial-close changes can refresh availability. Error/retry and no-account states are explicit. The detail endpoint remains authoritative if eligibility changes before opening.

The existing Account modal displays a return button naming the source. Source Modal/Drawer is suspended visually and for keyboard interaction, with its children still mounted. Thus source filters, tab, scroll and unsaved fields remain in place. Return, close and Escape resume the same source. Existing direct Account entry still returns to the Account list. No extra fiscal permissions or duplicated editor is introduced.

Verification includes API role/ID checks; PostgreSQL evidence for accepted earlier versions, archived/draft closes, merged and absent itineraries; desktop/mobile navigation for three roles and three sources; no-account and failed availability, failed account load, retry and preservation of unsaved fields through all three return methods. Regression of the existing standalone Account flow validates the shared modal change. Final evidence and counts are recorded in the progress tracker and root report.

Accounting decisions and production/operator acceptance remain pending. Opening Account does not save the source draft; the user returns to the existing source save workflow.
