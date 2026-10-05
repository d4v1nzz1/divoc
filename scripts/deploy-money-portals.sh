#!/usr/bin/env bash
set -euo pipefail
cd /opt/divoc
exec 9>/home/divoc/deploy-money-portals.lock
flock -n 9
base=665eecf8b11682d8a151c278e5147a359541e83b
test "$(git rev-parse HEAD)" = "$base"
test -z "$(git status --porcelain --untracked-files=no)"
git fetch /home/divoc/money-portals.bundle feat/ops-client-money-20261005
release=$(git rev-parse FETCH_HEAD)
git merge-base --is-ancestor "$base" "$release"
for service in divoc-api divoc-ops midivoc-client; do
  image=$(docker compose -f docker-compose.prod.yml images -q "$service")
  test -n "$image"
  docker tag "$image" "divoc-money-rollback-${service}:20261005"
done
cat > /home/divoc/money-portals-rollback.yml <<'YAML'
services:
  divoc-api:
    image: divoc-money-rollback-divoc-api:20261005
  divoc-ops:
    image: divoc-money-rollback-divoc-ops:20261005
  midivoc-client:
    image: divoc-money-rollback-midivoc-client:20261005
YAML
git merge --ff-only "$release"
export DIVOC_RELEASE_SHA="$release"
docker compose -f docker-compose.prod.yml build divoc-api divoc-ops midivoc-client
docker exec divoc-backup sh -c 'set -e; f=/backups/pre-money-portals-20261005.sql.gz; test ! -e "$f"; PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -h "$POSTGRES_HOST" -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-acl > /backups/pre-money-portals-20261005.sql; gzip /backups/pre-money-portals-20261005.sql; gzip -t "$f"; sha256sum "$f"'
docker tag divoc-prod-divoc-api divoc-prod-divoc-migrate
docker compose -f docker-compose.prod.yml run --rm --no-deps divoc-migrate
rollback() {
  docker compose -f docker-compose.prod.yml -f /home/divoc/money-portals-rollback.yml up -d --no-build --no-deps divoc-api divoc-ops midivoc-client
}
trap rollback ERR
docker compose -f docker-compose.prod.yml up -d --no-build --no-deps divoc-api divoc-ops midivoc-client
for attempt in $(seq 1 20); do
  if curl -fsS https://ops.cdivoc.com/api/public/health; then break; fi
  sleep 2
done
curl -fsS https://ops.cdivoc.com/api/public/health
for domain in ops.cdivoc.com clientes.cdivoc.com www.cdivoc.com conductores.cdivoc.com pasajero.cdivoc.com; do
  curl -fsS -o /dev/null -w "$domain %{http_code}\n" "https://$domain/"
done
trap - ERR
git rev-parse HEAD
docker compose -f docker-compose.prod.yml ps --format 'table {{.Name}}\t{{.Status}}'
date -u +%FT%TZ
