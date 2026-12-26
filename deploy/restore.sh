#!/usr/bin/env bash
# ============================================================
# CliniTrak — restauration d'une sauvegarde produite par backup.sh
#
#   ./restore.sh <archive.tar.gz> [--yes] [--restore-env]
#
# DESTRUCTIF : remplace le contenu de TOUTES les bases clinitrak_*, du volume MinIO et de la licence.
# Demande de taper RESTAURER (sauf --yes). --restore-env remplace aussi deploy/.env par celui de
# l'archive (l'actuel est conservé en .env.bak-<date>) ; automatique si deploy/.env n'existe pas.
# ============================================================
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

ARCHIVE=""; ASSUME_YES=0; RESTORE_ENV=0
while [ $# -gt 0 ]; do
  case "$1" in
    --yes) ASSUME_YES=1 ;;
    --restore-env) RESTORE_ENV=1 ;;
    -h|--help) sed -n '2,10p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) die "option inconnue : $1" ;;
    *) [ -z "$ARCHIVE" ] || die "une seule archive attendue."; ARCHIVE="$1" ;;
  esac
  shift
done
[ -n "$ARCHIVE" ] || die "usage : ./restore.sh <archive.tar.gz> [--yes] [--restore-env]"
[ -r "$ARCHIVE" ] || die "archive illisible : ${ARCHIVE}"
ARCHIVE="$(cd "$(dirname "$ARCHIVE")" && pwd)/$(basename "$ARCHIVE")"

umask 077
require_docker
cd "$DEPLOY_DIR"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
tar xzf "$ARCHIVE" -C "$WORK"
STAGE="$(find "$WORK" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
[ -n "$STAGE" ] && [ -f "${STAGE}/MANIFEST" ] || die "archive invalide (MANIFEST absent)."
(cd "$STAGE" && sha256sum --check --quiet SHA256SUMS) || die "contrôle d'intégrité SHA-256 en échec : archive corrompue ou modifiée."

if [ ! -f .env ]; then
  [ -f "${STAGE}/env" ] || die "deploy/.env absent et l'archive n'en contient pas."
  cp "${STAGE}/env" .env; chmod 600 .env
  log "deploy/.env restauré depuis l'archive."
elif [ "$RESTORE_ENV" -eq 1 ]; then
  [ -f "${STAGE}/env" ] || die "l'archive ne contient pas de .env."
  cp -p .env ".env.bak-$(date +%Y%m%d-%H%M%S)"
  cp "${STAGE}/env" .env; chmod 600 .env
  log "deploy/.env remplacé par celui de l'archive."
fi
load_install

log "Archive : $(basename "$ARCHIVE")"
sed 's/^/    /' "${STAGE}/MANIFEST" >&2
if [ "$ASSUME_YES" -ne 1 ]; then
  warn "toutes les données actuelles (bases, documents, licence) vont être REMPLACÉES par celles de l'archive."
  printf 'Tapez RESTAURER pour confirmer : ' >&2
  read -r answer
  [ "$answer" = "RESTAURER" ] || die "restauration annulée."
fi

log "Arrêt des services applicatifs..."
dc stop >/dev/null
dc up -d postgres >/dev/null
wait_healthy postgres 120 || die "postgres ne démarre pas."

for dump in "${STAGE}"/db/*.dump; do
  db="$(basename "$dump" .dump)"
  case "$db" in clinitrak_*) ;; *) die "nom de base inattendu : ${db}" ;; esac
  log "Restauration de ${db}..."
  dc exec -T postgres psql -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1 -q \
    -c "DROP DATABASE IF EXISTS ${db} WITH (FORCE)" -c "CREATE DATABASE ${db}" >/dev/null
  dc exec -T postgres pg_restore -U "$DB_USER" -d "$db" --no-owner --exit-on-error < "$dump" \
    || die "pg_restore de ${db} en échec : l'installation est dans un état intermédiaire, relancez la restauration."
done

if [ -f "${STAGE}/minio.tgz" ]; then
  if profile_active document; then
    log "Restauration du volume MinIO..."
    helper_run -v "$(volume_name minio_data):/data" -v "${STAGE}:/in:ro" "$HELPER_IMAGE" \
      sh -c 'find /data -mindepth 1 -delete && tar xzf /in/minio.tgz -C /data' \
      || die "restauration du volume MinIO en échec."
  else
    warn "l'archive contient MinIO mais le profil « document » n'est pas actif : ignoré."
  fi
fi

if [ -f "${STAGE}/${LICENSE_FILE_NAME}" ]; then
  log "Restauration de la licence..."
  install_license_file "${STAGE}/${LICENSE_FILE_NAME}"
fi

log "Redémarrage..."
dc up -d
if wait_healthy gateway 300; then
  log "Restauration terminée."
else
  die "la passerelle n'est pas saine après restauration : consultez les journaux (docker compose logs)."
fi
