#!/usr/bin/env bash
# =============================================================================
# lib.sh — fonctions communes des scripts de développement local (à sourcer, pas à exécuter)
# =============================================================================

# Racine du dépôt (scripts/dev/ -> ../..)
DEV_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${DEV_DIR}/../.." && pwd)"
ENV_FILE="${ROOT_DIR}/.env"
ENV_TEMPLATE="${ROOT_DIR}/.env.dev.example"
GENERATED_DIR="${DEV_DIR}/.generated"
PROJECT_NAME="clinitrak-dev"

# Services applicatifs : nom compose | port hôte | chemin de santé
# (l'ordre suit les dépendances du compose : auth d'abord, gateway en dernier)
SERVICES_TABLE=(
  "clinitrak-auth|8081|/api/v1/auth/health"
  "clinitrak-study|8082|/actuator/health"
  "clinitrak-ethics|8083|/actuator/health"
  "clinitrak-ctc|8084|/actuator/health"
  "clinitrak-pharmacy|8085|/actuator/health"
  "clinitrak-exchange|8086|/actuator/health"
  "clinitrak-billing|8087|/actuator/health"
  "clinitrak-document|8088|/actuator/health"
  "clinitrak-batch|8089|/actuator/health"
  "clinitrak-notification|8090|/actuator/health"
  "clinitrak-admin|8091|/actuator/health"
  "clinitrak-gateway|8080|/actuator/health"
)
INFRA_SERVICES=(postgres redis minio mailhog)

# ── Affichage ────────────────────────────────────────────────────────────────
if [ -t 1 ]; then
  C_RED=$'\033[0;31m'; C_GREEN=$'\033[0;32m'; C_YELLOW=$'\033[1;33m'; C_BOLD=$'\033[1m'; C_NC=$'\033[0m'
else
  C_RED=""; C_GREEN=""; C_YELLOW=""; C_BOLD=""; C_NC=""
fi
log_info() { printf '        %s\n' "$*"; }
log_ok()   { printf '%s[OK]%s     %s\n' "${C_GREEN}" "${C_NC}" "$*"; }
log_warn() { printf '%s[ATTENTION]%s %s\n' "${C_YELLOW}" "${C_NC}" "$*" >&2; }
log_err()  { printf '%s[ERREUR]%s  %s\n' "${C_RED}" "${C_NC}" "$*" >&2; }
log_step() { printf '\n%s== %s ==%s\n' "${C_BOLD}" "$*" "${C_NC}"; }
die()      { log_err "$*"; exit 1; }

# ── Utilitaires ──────────────────────────────────────────────────────────────

# need_cmd <commande> <conseil> : quitte si la commande est absente
need_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "Commande « $1 » introuvable. $2"
}

# env_get <CLÉ> [défaut] : lit une valeur de .env SANS le sourcer (les valeurs peuvent contenir $, ! ou des espaces)
env_get() {
  local key="$1" default="${2:-}" line value
  if [ -f "${ENV_FILE}" ]; then
    line="$(grep -E "^${key}=" "${ENV_FILE}" | tail -n 1 || true)"
    if [ -n "${line}" ]; then
      value="${line#*=}"
      # retire des guillemets simples ou doubles englobants
      if [[ "${value}" =~ ^\"(.*)\"$ ]] || [[ "${value}" =~ ^\'(.*)\'$ ]]; then
        value="${BASH_REMATCH[1]}"
      fi
      printf '%s' "${value}"
      return 0
    fi
  fi
  printf '%s' "${default}"
}

# port_listening <port> : vrai si quelque chose écoute sur 127.0.0.1:<port>
port_listening() {
  (exec 3<>"/dev/tcp/127.0.0.1/$1") >/dev/null 2>&1
}

# http_up <url> : vrai si l'URL répond 2xx
http_up() {
  curl -fsS -m 3 -o /dev/null "$1" >/dev/null 2>&1
}

# Compose : projet fixe (volumes stables), fichier de base + surcharge de dev.
# Sans .env on n'ajoute pas --env-file (down/status/logs doivent rester utilisables).
compose() {
  local args=(-p "${PROJECT_NAME}" --project-directory "${ROOT_DIR}"
              -f "${ROOT_DIR}/docker-compose.yml" -f "${ROOT_DIR}/docker-compose.dev.yml")
  if [ -f "${ENV_FILE}" ]; then
    args+=(--env-file "${ENV_FILE}")
  fi
  docker compose "${args[@]}" "$@"
}

# container_state <conteneur> : running | exited | restarting | ... | absent
container_state() {
  docker inspect -f '{{.State.Status}}' "$1" 2>/dev/null || printf 'absent'
}

# jwt_payload <jeton> : affiche la charge utile JSON décodée (Base64 URL sans remplissage)
jwt_payload() {
  local part pad
  part="$(printf '%s' "$1" | cut -d. -f2 | tr '_-' '/+')"
  pad=$(( (4 - ${#part} % 4) % 4 ))
  while [ "${pad}" -gt 0 ]; do part="${part}="; pad=$((pad - 1)); done
  printf '%s' "${part}" | base64 -d 2>/dev/null
}
