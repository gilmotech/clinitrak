#!/usr/bin/env bash
# ============================================================
# CliniTrak — bundle de support (à transmettre à l'éditeur)
#
#   ./support-bundle.sh [--dir <répertoire>] [--tail <lignes>]
#
# Contenu : état des conteneurs, versions, images, configuration masquée, santé, journaux nettoyés.
# JAMAIS inclus : secrets (valeur de toute variable dont le nom contient SECRET, PASSWORD, KEY, HASH
# ou TOKEN), fichier de licence, dump ou contenu de base de données, documents MinIO, `docker inspect`.
# Les journaux sont filtrés (jetons JWT, Bearer, secret=..., e-mails) ; relisez-les avant envoi.
# ============================================================
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

OUT_DIR="${CLINITRAK_SUPPORT_DIR:-${DEPLOY_DIR}/support}"; TAIL=2000
while [ $# -gt 0 ]; do
  case "$1" in
    --dir)  [ $# -ge 2 ] || die "--dir attend un répertoire"; OUT_DIR="$2"; shift ;;
    --tail) [ $# -ge 2 ] || die "--tail attend un nombre"; TAIL="$2"; shift ;;
    -h|--help) sed -n '2,11p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "argument inconnu : $1" ;;
  esac
  shift
done
[[ "$TAIL" =~ ^[0-9]+$ ]] || die "--tail attend un nombre."

umask 077
require_docker
load_install

mkdir -p "$OUT_DIR"; chmod 700 "$OUT_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
WORK="$(mktemp -d "${OUT_DIR}/.work-${STAMP}.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
S="${WORK}/clinitrak-support-${STAMP}"
mkdir -p "${S}/logs" "${S}/config"

log "Collecte de l'état..."
{
  echo "date=$(date -Iseconds)"
  echo "bundle=${BUNDLE}"
  echo "version=$(env_get .env CLINITRAK_VERSION latest)"
  echo "mode=$(env_get .env CLINITRAK_DEPLOYMENT_MODE SAAS)"
  echo "profiles=${PROFILES}"
  echo "hote=$(uname -sr)"
  [ -r /etc/os-release ] && grep -E '^(PRETTY_NAME|VERSION_ID)=' /etc/os-release
  echo "licence_presente=$(helper_run -v "$(volume_name license):/l:ro" "$HELPER_IMAGE" sh -c "test -f /l/${LICENSE_FILE_NAME} && echo oui || echo non" 2>/dev/null || echo inconnu)"
} > "${S}/resume.txt"

docker version 2>&1 | mask_config > "${S}/versions-docker.txt" || true
docker compose version >> "${S}/versions-docker.txt" 2>&1 || true
dc ps -a > "${S}/compose-ps.txt" 2>&1 || true
dc images > "${S}/images.txt" 2>&1 || true
df -h > "${S}/disque-hote.txt" 2>&1 || true
docker system df > "${S}/docker-system-df.txt" 2>&1 || true

# Configuration : .env et compose résolu, valeurs sensibles masquées
mask_config < .env > "${S}/config/env.masque"
mask_config < "bundles/${BUNDLE}.env" > "${S}/config/bundle-${BUNDLE}.env"
dc config 2>/dev/null | mask_config > "${S}/config/compose-resolu.yml" || true

# Santé de la passerelle (réponse actuator : statut des composants, sans données métier)
dc exec -T gateway wget -qO- http://localhost:8080/actuator/health 2>&1 | scrub_logs > "${S}/sante-gateway.json" || true

log "Collecte des journaux (${TAIL} dernières lignes par service)..."
for svc in $(dc config --services); do
  dc logs --no-color --timestamps --tail "$TAIL" "$svc" 2>&1 | scrub_logs > "${S}/logs/${svc}.log" || true
done

ARCHIVE="${OUT_DIR}/clinitrak-support-${STAMP}.tar.gz"
tar czf "$ARCHIVE" -C "$WORK" "clinitrak-support-${STAMP}"
chmod 600 "$ARCHIVE"
log "Bundle de support créé : ${ARCHIVE}"
log "Il ne contient ni secret ni dump de base ; relisez tout de même les journaux avant de l'envoyer."
printf '%s\n' "$ARCHIVE"
