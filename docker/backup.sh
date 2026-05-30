#!/bin/sh
# ==============================================================
# DIVOC · PostgreSQL backup script
# Runs inside (or alongside) the postgres container.
# Schedule: daily via cron (see backup.cron)
# Retention: 30 days
# ==============================================================

set -e

BACKUP_DIR="${BACKUP_DIR:-/backups}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
FILENAME="${BACKUP_DIR}/divoc_${TIMESTAMP}.sql.gz"

# Required env vars (set via docker-compose or .env)
: "${POSTGRES_HOST:=postgres}"
: "${POSTGRES_PORT:=5432}"
: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is required}"
: "${POSTGRES_DB:=divoc}"

mkdir -p "$BACKUP_DIR"

echo "[backup] Starting dump: $FILENAME"

PGPASSWORD="$POSTGRES_PASSWORD" pg_dump \
  -h "$POSTGRES_HOST" \
  -p "$POSTGRES_PORT" \
  -U "$POSTGRES_USER" \
  -d "$POSTGRES_DB" \
  --no-password \
  --format=plain \
  --no-owner \
  --no-privileges \
  | gzip > "$FILENAME"

echo "[backup] Dump complete: $(du -sh "$FILENAME" | cut -f1)"

# Remove backups older than 30 days
find "$BACKUP_DIR" -name "divoc_*.sql.gz" -mtime +30 -delete
echo "[backup] Old backups pruned (retention: 30 days)"

# List remaining backups
COUNT=$(find "$BACKUP_DIR" -name "divoc_*.sql.gz" | wc -l)
echo "[backup] Backup files on disk: $COUNT"
