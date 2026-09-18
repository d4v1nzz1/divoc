# Request claim modal refresh

Deployed and verified on Hetzner at 2026-09-18 04:16 UTC (September 17 in America/Denver).

- Release tag: `release-20260917-request-claim`.
- Deployed commit: `1ae5e6864042bed283b2e296699ad90361473c7a`.
- Previous server commit: `97fe4f8a5c936be9364d8421179d94e5a00a2a9b`.
- Bundle: `deliverables/divoc-release-20260917-request-claim.bundle`.
- Bundle SHA-256: `f2be84c40f08def2a2a48fec2b78976ed63589502436692257c86252af9f4d59`.
- Active OPS image: `sha256:fc6303cbcf44cc5864f58f71fefa646a1534e0ced3203f1373c9056c6d364885`.

Claiming a notification already changed its linked request to `in_review` on the server. The client invalidated only notification queries, so the immediate detail/list reload returned the fresh 30-second cache containing `received`. Notification mutations now also invalidate reservation/request and dashboard queries before returning. The existing modal reload obtains the new status and displays **Diseñar y cotizar**, **Rechazar** and **Cancelar solicitud** immediately. Release notifications use the same dependency correction.

Validation:

- Reproduced the missing modal transition against the previous production assets with intercepted synthetic API responses.
- Frozen dependency install, full workspace typecheck, full workspace build and `git diff --check` passed.
- API suite: 614 passed; 11 opt-in tests skipped as configured.
- `scripts/verify-request-claim.cjs` passed locally and against deployed production assets for admin, ops and coordinador. It verifies the status, three enabled buttons, removal of the claim button, updated list, fresh detail/list GETs, one claim and no page reload. WebSockets are blocked to prove the transition does not depend on event timing. All API calls are intercepted; verification did not alter production requests.
- Only `divoc-ops` was rebuilt and recreated. No database migration, API restart or dependency change.
- API/database health returned `ok`; all five canonical portals returned HTTP 200; OPS startup logs contained no error-level entries.
- Pre-deployment backup `/backups/divoc_20260917_221342.sql.gz` completed (2.4 MB) and passed gzip integrity verification. Backup script reported local-only storage because Restic is not configured.

To repeat the browser regression, make Playwright available as `playwright` or set `PLAYWRIGHT_MODULE` to its installed module directory, with Chrome installed. Run `node scripts/verify-request-claim.cjs` after building OPS, or append `--production` to verify deployed assets with the same intercepted fixtures.

Rollback image retained as `divoc-rollback-ops:pre-request-claim-20260917` (previous image `sha256:a4d0526b66e725aa55844857d882148d2b705ac6d0f6821514d873694b32205d`). Roll back only OPS:

```sh
cd /opt/divoc
git checkout --detach 97fe4f8a5c936be9364d8421179d94e5a00a2a9b
docker image tag divoc-rollback-ops:pre-request-claim-20260917 divoc-prod-divoc-ops:latest
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-build --no-deps divoc-ops
```
