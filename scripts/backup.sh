#!/bin/bash
# ============================================================
# DIVOC · Database Backup Script
# Compromiso contractual: backups bajo control total del cliente
# ============================================================

set -euo pipefail

# Cargar variables de entorno (tolera BOM UTF-8 y valores con espacios/comillas)
if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  source <(sed '1s/^\xEF\xBB\xBF//' .env)
  set +a
fi

# Configuración
BACKUP_DIR="${BACKUP_DIR:-/var/backups/divoc}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/divoc_${TIMESTAMP}.sql.gz"

# Asegurar directorio
mkdir -p "${BACKUP_DIR}"

echo "📦 Iniciando backup de DIVOC..."
echo "   Destino: ${BACKUP_FILE}"

# Ejecutar pg_dump dentro del contenedor postgres
docker exec divoc-postgres pg_dump \
  -U "${POSTGRES_USER:-divoc}" \
  -d "${POSTGRES_DB:-divoc}" \
  --format=plain \
  --no-owner \
  --no-acl \
  --clean \
  --if-exists \
  | gzip > "${BACKUP_FILE}"

# Verificar tamaño
BACKUP_SIZE=$(du -h "${BACKUP_FILE}" | cut -f1)
echo "✓ Backup creado: ${BACKUP_SIZE}"

# Limpiar backups antiguos
echo "🧹 Limpiando backups con más de ${RETENTION_DAYS} días..."
find "${BACKUP_DIR}" -name "divoc_*.sql.gz" -type f -mtime +${RETENTION_DAYS} -delete

# Opcional: sincronizar a destino remoto
if [ -n "${BACKUP_REMOTE_DESTINATION:-}" ]; then
  echo "☁️ Sincronizando a destino remoto..."
  # rsync -avz "${BACKUP_FILE}" "${BACKUP_REMOTE_DESTINATION}/"
  # O usar rclone, mc, aws s3 cp, etc.
fi

# Resumen
TOTAL_BACKUPS=$(ls -1 "${BACKUP_DIR}"/divoc_*.sql.gz 2>/dev/null | wc -l)
TOTAL_SIZE=$(du -sh "${BACKUP_DIR}" 2>/dev/null | cut -f1)
echo ""
echo "📊 Estado de backups:"
echo "   Total de archivos: ${TOTAL_BACKUPS}"
echo "   Tamaño total:     ${TOTAL_SIZE}"
echo ""
echo "✅ Backup completado exitosamente"
