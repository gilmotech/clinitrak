#!/usr/bin/env bash
# =============================================================================
# logs.sh — journaux d'un service de la pile de développement
#
# Usage :
#   scripts/dev/logs.sh <service> [-n LIGNES] [--no-follow]
#   scripts/dev/logs.sh auth            # nom court : auth, study, ethics, ctc, pharmacy, exchange, billing,
#   scripts/dev/logs.sh clinitrak-auth  #   document, batch, notification, admin, gateway, postgres, redis, minio, mailhog
#   scripts/dev/logs.sh all -n 50 --no-follow
# =============================================================================
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

usage() { sed -n '2,10p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

SERVICE=""
LINES=200
FOLLOW=1
while [ $# -gt 0 ]; do
  case "$1" in
    -n)          shift; LINES="${1:-}"; [[ "${LINES}" =~ ^[0-9]+$ ]] || die "-n attend un nombre de lignes" ;;
    --no-follow) FOLLOW=0 ;;
    -h|--help)   usage; exit 0 ;;
    -*)          usage; die "Option inconnue : $1" ;;
    *)           [ -z "${SERVICE}" ] || die "Un seul service à la fois (ou « all »)."; SERVICE="$1" ;;
  esac
  shift
done
[ -n "${SERVICE}" ] || { usage; die "Préciser un service."; }

need_cmd docker "Installer Docker : https://docs.docker.com/engine/install/"
cd "${ROOT_DIR}"

args=(logs --tail "${LINES}")
[ "${FOLLOW}" -eq 1 ] && args+=(--follow)

if [ "${SERVICE}" = "all" ]; then
  compose "${args[@]}"
  exit 0
fi

case "${SERVICE}" in
  postgres|redis|minio|mailhog|clinitrak-*) name="${SERVICE}" ;;
  *)                                        name="clinitrak-${SERVICE}" ;;
esac
compose config --services | grep -qx "${name}" || die "Service inconnu : ${SERVICE} (services : $(compose config --services | tr '\n' ' '))"
compose "${args[@]}" "${name}"
