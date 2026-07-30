#!/bin/sh
# ==============================================================
# DIVOC · PostgreSQL backup script
# Runs inside (or alongside) the postgres container.
# Schedule: daily via cron (see backup.cron)
# Retention: 30 days
# ==============================================================

set -e

BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
FILENAME="${BACKUP_DIR}/divoc_${TIMESTAMP}.sql.gz"
PARTIAL="${FILENAME}.partial"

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
  | gzip > "$PARTIAL"

# Never expose a half-written dump to the API.
gzip -t "$PARTIAL"
mv "$PARTIAL" "$FILENAME"
sha256sum "$FILENAME" > "${FILENAME}.sha256"

echo "[backup] Dump complete: $(du -sh "$FILENAME" | cut -f1)"

# Remove old local backups.
find "$BACKUP_DIR" -name "divoc_*.sql.gz" -mtime +"$RETENTION_DAYS" -delete
find "$BACKUP_DIR" -name "divoc_*.sql.gz.sha256" -mtime +"$RETENTION_DAYS" -delete
find "$BACKUP_DIR" -name "*.partial" -type f -mtime +1 -delete
echo "[backup] Old local backups pruned (retention: ${RETENTION_DAYS} days)"

# Optional encrypted offsite copy. The Restic repository must be initialized
# once during provisioning; authentication or upload failures make this run fail.
if [ -n "${RESTIC_REPOSITORY:-}" ]; then
  : "${AWS_DEFAULT_REGION:?AWS_DEFAULT_REGION is required when Restic is enabled}"
  : "${AWS_ACCESS_KEY_ID:?AWS_ACCESS_KEY_ID is required when Restic is enabled}"
  : "${AWS_SECRET_ACCESS_KEY:?AWS_SECRET_ACCESS_KEY is required when Restic is enabled}"
  : "${RESTIC_PASSWORD:?RESTIC_PASSWORD is required when Restic is enabled}"

  echo "[backup] Uploading encrypted snapshot to Object Storage"
  restic backup "$FILENAME" "${FILENAME}.sha256" \
    --host "${RESTIC_HOST:-divoc-prod}" \
    --tag postgresql
  restic forget \
    --host "${RESTIC_HOST:-divoc-prod}" \
    --tag postgresql \
    --keep-daily "${RESTIC_KEEP_DAILY:-30}" \
    --keep-weekly "${RESTIC_KEEP_WEEKLY:-12}" \
    --keep-monthly "${RESTIC_KEEP_MONTHLY:-12}" \
    --prune
  restic check
  echo "[backup] Offsite snapshot verified"
else
  echo "[backup] WARNING: RESTIC_REPOSITORY is not configured; backup is local only"
fi

# List remaining backups
COUNT=$(find "$BACKUP_DIR" -name "divoc_*.sql.gz" | wc -l)
echo "[backup] Backup files on disk: $COUNT"
