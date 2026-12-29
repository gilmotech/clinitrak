#!/usr/bin/env bash
# ============================================================
# CliniTrak — mise à jour vers une version, avec retour arrière automatique
#
#   ./upgrade.sh <version> [--archive <images.tar>] [--yes]
#
# 1. sauvegarde préalable OBLIGATOIRE (backup.sh) ; en cas d'échec, rien n'est modifié ;
# 2. étiquetage des images actuelles (pre-upgrade-<date>) pour pouvoir y revenir ;
# 3. pull (ou `docker load -i` avec --archive pour un site hors ligne), puis `up -d` ;
#    les migrations Liquibase s'exécutent au démarrage des services ;
# 4. attente de la santé de tous les services ; sinon retour arrière automatique :
#    ancienne version dans .env, images re-étiquetées, restauration du dump, redémarrage.
# ============================================================
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

NEW_VERSION=""; IMAGES_ARCHIVE=""; ASSUME_YES=0
while [ $# -gt 0 ]; do
  case "$1" in
    --archive) [ $# -ge 2 ] || die "--archive attend un fichier"; IMAGES_ARCHIVE="$2"; shift ;;
    --yes) ASSUME_YES=1 ;;
    -h|--help) sed -n '2,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) die "option inconnue : $1" ;;
    *) [ -z "$NEW_VERSION" ] || die "une seule version attendue."; NEW_VERSION="$1" ;;
  esac
  shift
done
[ -n "$NEW_VERSION" ] || die "usage : ./upgrade.sh <version> [--archive <images.tar>] [--yes]"
[[ "$NEW_VERSION" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$ ]] || die "version invalide : ${NEW_VERSION}"
if [ -n "$IMAGES_ARCHIVE" ]; then [ -r "$IMAGES_ARCHIVE" ] || die "archive d'images illisible : ${IMAGES_ARCHIVE}"; fi

umask 077
require_docker
load_install

PREV_VERSION="$(env_get .env CLINITRAK_VERSION latest)"
[ "$PREV_VERSION" != "$NEW_VERSION" ] || warn "la version demandée est déjà configurée (${PREV_VERSION}) : les images seront simplement rafraîchies."

if [ "$ASSUME_YES" -ne 1 ]; then
  printf 'Mettre à jour CliniTrak %s -> %s (bundle %s) ? Une sauvegarde sera faite. [o/N] ' "$PREV_VERSION" "$NEW_VERSION" "$BUNDLE" >&2
  read -r answer
  case "$answer" in o|O|oui|OUI|y|Y) ;; *) die "mise à jour annulée." ;; esac
fi

# 1. Sauvegarde obligatoire
log "Sauvegarde préalable..."
BACKUP_ARCHIVE="$("${DEPLOY_DIR}/backup.sh" | tail -n 1)" || die "sauvegarde en échec : mise à jour abandonnée, rien n'a été modifié."
[ -f "$BACKUP_ARCHIVE" ] || die "sauvegarde introuvable après exécution : mise à jour abandonnée."

# 2. Étiquetage des images actuelles (celles du registre CliniTrak uniquement)
STAMP="$(date +%Y%m%d%H%M%S)"
RETAGGED=()
for img in $(dc config --images 2>/dev/null | sort -u); do
  case "$img" in "${REGISTRY}/"*) ;; *) continue ;; esac
  if docker image inspect "$img" >/dev/null 2>&1; then
    repo="${img%:*}"
    docker tag "$img" "${repo}:pre-upgrade-${STAMP}"
    RETAGGED+=("${img}|${repo}:pre-upgrade-${STAMP}")
  fi
done
log "${#RETAGGED[@]} image(s) conservée(s) sous l'étiquette pre-upgrade-${STAMP}."

ENV_BACKUP=".env.pre-upgrade-${STAMP}"
cp -p .env "$ENV_BACKUP"

rollback() {
  warn "ÉCHEC de la mise à jour : retour arrière vers ${PREV_VERSION}."
  dc stop >/dev/null 2>&1 || true
  cp -p "$ENV_BACKUP" .env
  local pair
  for pair in "${RETAGGED[@]}"; do
    docker tag "${pair#*|}" "${pair%%|*}" || warn "retag impossible : ${pair%%|*}"
  done
  if "${DEPLOY_DIR}/restore.sh" "$BACKUP_ARCHIVE" --yes; then
    log "Retour arrière terminé : version ${PREV_VERSION} restaurée avec ses données."
  else
    warn "la restauration automatique a échoué. Sauvegarde conservée : ${BACKUP_ARCHIVE} ; images : étiquette pre-upgrade-${STAMP}."
  fi
  exit 1
}

# 3. Nouvelle version
env_set .env CLINITRAK_VERSION "$NEW_VERSION"

if [ -n "$IMAGES_ARCHIVE" ]; then
  log "Chargement des images depuis $(basename "$IMAGES_ARCHIVE")..."
  docker load -i "$IMAGES_ARCHIVE" >/dev/null || rollback
else
  log "Téléchargement des images ${NEW_VERSION}..."
  dc pull --quiet || rollback
fi

log "Démarrage de la nouvelle version (migrations Liquibase au démarrage)..."
dc up -d --remove-orphans || rollback

# 4. Santé
log "Attente de la santé des services (jusqu'à 5 min chacun)..."
wait_all_healthy 300 || rollback
wait_healthy gateway 60 || rollback

rm -f "$ENV_BACKUP"
log "Mise à jour terminée : ${PREV_VERSION} -> ${NEW_VERSION}. Sauvegarde préalable conservée : ${BACKUP_ARCHIVE}"
