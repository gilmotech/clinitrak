#!/usr/bin/env bash
# =============================================================================
# down.sh — arrête la pile de développement CliniTrak
#
# Usage :
#   scripts/dev/down.sh                 # arrête et supprime les conteneurs ; les données (volumes) sont conservées
#   scripts/dev/down.sh --reset         # supprime AUSSI les volumes (base, Redis, MinIO) après confirmation
#   scripts/dev/down.sh --reset --yes   # idem sans confirmation (scripts, intégration continue)
#
# --reset efface toutes les données locales et les fichiers générés par seed.sh : relancer ensuite up.sh.
# Le fichier .env (secrets de dev) est conservé : il doit rester cohérent avec un volume de base existant.
# =============================================================================
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

RESET=0
ASSUME_YES=0
while [ $# -gt 0 ]; do
  case "$1" in
    --reset)   RESET=1 ;;
    --yes|-y)  ASSUME_YES=1 ;;
    -h|--help) sed -n '2,11p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *)         die "Option inconnue : $1 (voir --help)" ;;
  esac
  shift
done

need_cmd docker "Installer Docker : https://docs.docker.com/engine/install/"
cd "${ROOT_DIR}"

if [ "${RESET}" -eq 0 ]; then
  log_step "Arrêt de la pile (données conservées)"
  compose down --remove-orphans
  log_ok "pile arrêtée ; relancer avec scripts/dev/up.sh"
  exit 0
fi

log_step "Réinitialisation complète"
log_warn "Ceci supprime les volumes du projet « ${PROJECT_NAME} » : bases PostgreSQL, Redis, MinIO, et ${GENERATED_DIR#"${ROOT_DIR}"/}/."
if [ "${ASSUME_YES}" -ne 1 ]; then
  [ -t 0 ] || die "Entrée non interactive : confirmer explicitement avec --yes."
  read -r -p "Taper « oui » pour effacer toutes les données locales : " answer
  [ "${answer}" = "oui" ] || { log_info "Annulé, rien n'a été supprimé."; exit 0; }
fi
compose down --volumes --remove-orphans
rm -rf "${GENERATED_DIR}"
log_ok "volumes et fichiers générés supprimés ; relancer avec scripts/dev/up.sh"
