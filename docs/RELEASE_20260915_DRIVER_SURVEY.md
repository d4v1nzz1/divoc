# Driver direct collection and optional survey

- Release: `release-20260915-driver-survey`
- Commit: `ca3364d703d4c4893578d6f624e81bfc8d28ae19`
- Previous production commit: `1c718ffa45756b10bae74fb1b97be5a208dfe7ae`
- Bundle SHA-256: `107684499bc3d579d7ac7ecfee739c430040e28b132c1038267b35dac8ab1d26`
- Backup: `/backups/divoc_20260915_065241.sql.gz` (local server backup).

## Behavior

- Percentage tip choices: 0%, 10%, 15%, 20%; default 0%. Existing contracts with service included retain their restriction on additional tips.
- Only the final total is displayed. Payment method and notes retain their behavior.
- Optional experience choices: Mala, Buena, Excelente. Clicking the selected choice clears it.
- Collection creates the financial records, completes the reservation, releases resources using existing availability rules, and records the optional experience in completion event metadata and the audit log, in one transaction.
- Completed collection retries return the existing result without charging again.
- No schema migration required.

## Validation

- 36 related unit tests passed (driver portal, financial calculation, operational flow).
- Driver production build and API typecheck passed.
- Playwright with a 390 px mobile viewport and mocked API verified percentage selection, total, hidden breakdown, survey deselection, and payloads both with and without an answer. No real payment was created by this check.

## Production verification

- Activated API and driver portal in Hetzner on 2026-09-15 at 12:54 UTC.
- API image revision matches the release commit; API health reports `status: ok`, `db: ok`.
- Driver portal returns HTTP 200.
- Repeated the mobile browser checks against the published frontend, intercepting API calls with synthetic data; both answered and unanswered survey flows passed.
- PostgreSQL remains healthy; API startup logs show normal initialization.
