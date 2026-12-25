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

# Ports publiés sur l'hôte (127.0.0.1) : chaque port est une variable de .env ; défauts de développement choisis
# hors des ports usuels (voir docker-compose.dev.yml et .env.dev.example). Les ports internes des conteneurs ne changent pas.
# dev_port <VARIABLE> : valeur effective (.env, sinon défaut de dev)
dev_port() {
  local default
  case "$1" in
    DB_PORT)             default=15432 ;;
    REDIS_PORT)          default=16379 ;;
    MINIO_PORT)          default=19000 ;;
    MINIO_CONSOLE_PORT)  default=19001 ;;
    MAILHOG_SMTP_PORT)   default=11025 ;;
    MAILHOG_UI_PORT)     default=18025 ;;
    GATEWAY_PORT)        default=18080 ;;
    AUTH_PORT)           default=18081 ;;
    STUDY_PORT)          default=18082 ;;
    ETHICS_PORT)         default=18083 ;;
    CTC_PORT)            default=18084 ;;
    PHARMACY_PORT)       default=18085 ;;
    EXCHANGE_PORT)       default=18086 ;;
    BILLING_PORT)        default=18087 ;;
    DOCUMENT_PORT)       default=18088 ;;
    BATCH_PORT)          default=18089 ;;
    NOTIFICATION_PORT)   default=18090 ;;
    ADMIN_PORT)          default=18091 ;;
    FRONTEND_PORT)       default=4200 ;;
    *)                   default="" ;;
  esac
  env_get "$1" "${default}"
}

# Services applicatifs : nom compose | port hôte effectif | chemin de santé
# (l'ordre suit les dépendances du compose : auth d'abord, gateway en dernier). Rappeler refresh_services après
# la création de .env.
SERVICES_TABLE=()
refresh_services() {
  SERVICES_TABLE=(
    "clinitrak-auth|$(dev_port AUTH_PORT)|/api/v1/auth/health"
    "clinitrak-study|$(dev_port STUDY_PORT)|/actuator/health"
    "clinitrak-ethics|$(dev_port ETHICS_PORT)|/actuator/health"
    "clinitrak-ctc|$(dev_port CTC_PORT)|/actuator/health"
    "clinitrak-pharmacy|$(dev_port PHARMACY_PORT)|/actuator/health"
    "clinitrak-exchange|$(dev_port EXCHANGE_PORT)|/actuator/health"
    "clinitrak-billing|$(dev_port BILLING_PORT)|/actuator/health"
    "clinitrak-document|$(dev_port DOCUMENT_PORT)|/actuator/health"
    "clinitrak-batch|$(dev_port BATCH_PORT)|/actuator/health"
    "clinitrak-notification|$(dev_port NOTIFICATION_PORT)|/actuator/health"
    "clinitrak-admin|$(dev_port ADMIN_PORT)|/actuator/health"
    "clinitrak-gateway|$(dev_port GATEWAY_PORT)|/actuator/health"
  )
}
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

refresh_services
