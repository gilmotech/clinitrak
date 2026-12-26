#!/usr/bin/env bash
# ============================================================
# CliniTrak — sauvegarde complète d'une installation locale
#
#   ./backup.sh [--dir <répertoire>]
#
# Archive horodatée (chmod 600) contenant : dump pg_dump (format custom) de chaque base clinitrak_*,
# volume MinIO (si le profil « document » est actif), fichier de licence, copie de deploy/.env
# (indispensable pour relire les données chiffrées : PHARMACY_ENCRYPTION_KEY) et un manifeste avec sommes SHA-256.
# L'archive contient donc des secrets ET des données patients : la stocker chiffrée, hors du serveur.
# Dernière ligne de la sortie standard : chemin de l'archive (utilisé par upgrade.sh).
# ============================================================
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

BACKUP_DIR="${CLINITRAK_BACKUP_DIR:-${DEPLOY_DIR}/backups}"
while [ $# -gt 0 ]; do
  case "$1" in
    --dir) [ $# -ge 2 ] || die "--dir attend un répertoire"; BACKUP_DIR="$2"; shift ;;
    -h|--help) sed -n '2,12p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "argument inconnu : $1" ;;
  esac
  shift
done

umask 077
require_docker
load_install

cid="$(dc ps -q postgres | head -n 1 || true)"
[ -n "$cid" ] || die "le conteneur postgres n'est pas démarré : rien à sauvegarder."

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
WORK="$(mktemp -d "${BACKUP_DIR}/.work-${STAMP}.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
STAGE="${WORK}/clinitrak-backup-${STAMP}"
mkdir -p "${STAGE}/db"

log "Sauvegarde des bases PostgreSQL..."
dbs="$(dc exec -T postgres psql -U "$DB_USER" -d postgres -Atc \
  "SELECT datname FROM pg_database WHERE datname LIKE 'clinitrak\_%' ORDER BY 1")"
[ -n "$dbs" ] || die "aucune base clinitrak_* trouvée."
for db in $dbs; do
  log "  - ${db}"
  dc exec -T postgres pg_dump -U "$DB_USER" -Fc --no-owner "$db" > "${STAGE}/db/${db}.dump" \
    || die "pg_dump de ${db} en échec."
done

if profile_active document; then
  log "Sauvegarde du volume MinIO (documents)..."
  helper_run -v "$(volume_name minio_data):/data:ro" -v "${STAGE}:/out" "$HELPER_IMAGE" \
    sh -c "tar czf /out/minio.tgz -C /data . && chown $(id -u):$(id -g) /out/minio.tgz" \
    || die "archivage du volume MinIO en échec."
fi

log "Sauvegarde de la licence..."
if helper_run -v "$(volume_name license):/l:ro" -v "${STAGE}:/out" "$HELPER_IMAGE" \
     sh -c "test -f /l/${LICENSE_FILE_NAME} && cp /l/${LICENSE_FILE_NAME} /out/ && chown $(id -u):$(id -g) /out/${LICENSE_FILE_NAME}" 2>/dev/null; then
  :
else
  warn "aucun fichier de licence dans le volume (rien à sauvegarder)."
fi

cp -p .env "${STAGE}/env"
{
  echo "date=$(date -Iseconds)"
  echo "bundle=${BUNDLE}"
  echo "profiles=${PROFILES}"
  echo "version=$(env_get .env CLINITRAK_VERSION latest)"
  echo "databases=$(echo "$dbs" | tr '\n' ' ')"
} > "${STAGE}/MANIFEST"
(cd "$STAGE" && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS)

ARCHIVE="${BACKUP_DIR}/clinitrak-backup-${STAMP}.tar.gz"
tar czf "$ARCHIVE" -C "$WORK" "clinitrak-backup-${STAMP}"
chmod 600 "$ARCHIVE"
log "Sauvegarde terminée ($(du -h "$ARCHIVE" | cut -f1)). Elle contient des données sensibles : chiffrez-la et copiez-la hors du serveur."
printf '%s\n' "$ARCHIVE"
