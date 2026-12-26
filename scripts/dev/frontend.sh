#!/usr/bin/env bash
# =============================================================================
# frontend.sh — lance le frontend Angular en développement (http://localhost:4200)
#
# Usage : scripts/dev/frontend.sh [--port 4200] [--host 127.0.0.1] [--install]   (port par défaut : FRONTEND_PORT de .env)
#
# /api est relayé vers la gateway choisie (GATEWAY_PORT de .env, défaut 18080) par un fichier proxy GÉNÉRÉ dans
# scripts/dev/.generated/proxy.conf.json ; clinitrak-frontend/proxy.conf.json (8080) n'est pas utilisé ni modifié.
# Il faut donc que la pile tourne (scripts/dev/up.sh). Ctrl+C pour arrêter.
# --install force `npm ci` même si node_modules existe.
# =============================================================================
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

PORT="$(dev_port FRONTEND_PORT)"
HOST=""
FORCE_INSTALL=0
while [ $# -gt 0 ]; do
  case "$1" in
    --port)    shift; PORT="${1:-}"; [[ "${PORT}" =~ ^[0-9]+$ ]] || die "--port attend un numéro de port" ;;
    --host)    shift; HOST="${1:-}"; [ -n "${HOST}" ] || die "--host attend une adresse" ;;
    --install) FORCE_INSTALL=1 ;;
    -h|--help) sed -n '2,10p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *)         die "Option inconnue : $1 (voir --help)" ;;
  esac
  shift
done

need_cmd node "Installer Node.js >= 20.19 (https://nodejs.org ou nvm)."
need_cmd npm  "npm est fourni avec Node.js."
node_major="$(node -p 'process.versions.node.split(".")[0]')"
[ "${node_major}" -ge 20 ] || die "Node.js $(node -v) est trop ancien : Angular 20 exige Node >= 20.19."

if port_listening "${PORT}"; then
  die "Le port ${PORT} est déjà utilisé (un ng serve tourne peut-être déjà). Utiliser --port <autre>."
fi
GATEWAY_PORT="$(dev_port GATEWAY_PORT)"
if ! http_up "http://127.0.0.1:${GATEWAY_PORT}/actuator/health"; then
  log_warn "La gateway ne répond pas sur :${GATEWAY_PORT} : l'interface démarrera mais les appels /api échoueront. Lancer scripts/dev/up.sh."
fi

cd "${ROOT_DIR}/clinitrak-frontend"
if [ "${FORCE_INSTALL}" -eq 1 ] || [ ! -d node_modules ]; then
  log_step "Installation des dépendances (npm ci)"
  npm ci || npm ci --legacy-peer-deps   # peerDependencies PrimeNG/Angular en conflit : repli documenté
fi

mkdir -p "${GENERATED_DIR}"
PROXY_FILE="${GENERATED_DIR}/proxy.conf.json"
cat > "${PROXY_FILE}" <<JSON
{
  "/api": {
    "target": "http://localhost:${GATEWAY_PORT}",
    "secure": false,
    "changeOrigin": true,
    "logLevel": "debug"
  }
}
JSON

log_step "Frontend sur http://localhost:${PORT} (proxy /api -> http://localhost:${GATEWAY_PORT})"
extra=(--port "${PORT}" --proxy-config "${PROXY_FILE}")
[ -z "${HOST}" ] || extra+=(--host "${HOST}")
# `ng serve` direct : `npm start` impose déjà --proxy-config proxy.conf.json (8080), un second --proxy-config entrerait en conflit
exec npx --no-install ng serve "${extra[@]}"
