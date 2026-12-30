#!/usr/bin/env bash
# =============================================================================
# up.sh — démarre CliniTrak en local (infrastructure + 11 services + gateway) puis charge les données de recette
#
# Usage :
#   scripts/dev/up.sh                  # pile complète, attente de santé, puis seed.sh
#   scripts/dev/up.sh --build          # reconstruit toutes les images (après un changement de code)
#   scripts/dev/up.sh --infra-only     # postgres, redis, minio, mailhog seulement (services lancés depuis l'IDE/mvn)
#   scripts/dev/up.sh --no-seed        # ne charge pas les comptes de recette
#   scripts/dev/up.sh --timeout 1200   # délai maximal d'attente de santé, en secondes (défaut 900)
#
# Le frontend se lance à part : scripts/dev/frontend.sh
# Rien n'est jamais déployé ni poussé par ce script ; il ne touche que les conteneurs du projet « clinitrak-dev ».
# =============================================================================
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

INFRA_ONLY=0
FORCE_BUILD=0
RUN_SEED=1
TIMEOUT=900

usage() { sed -n '2,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

while [ $# -gt 0 ]; do
  case "$1" in
    --infra-only) INFRA_ONLY=1 ;;
    --build)      FORCE_BUILD=1 ;;
    --no-seed)    RUN_SEED=0 ;;
    --timeout)    shift; TIMEOUT="${1:-}"; [[ "${TIMEOUT}" =~ ^[0-9]+$ ]] || die "--timeout attend un nombre de secondes" ;;
    -h|--help)    usage; exit 0 ;;
    *)            usage; die "Option inconnue : $1" ;;
  esac
  shift
done

# ── 1. Prérequis ─────────────────────────────────────────────────────────────
check_prerequisites() {
  log_step "Prérequis"
  need_cmd docker  "Installer Docker : https://docs.docker.com/engine/install/"
  docker compose version >/dev/null 2>&1 || die "Le plugin « docker compose » (v2) est absent. Voir https://docs.docker.com/compose/install/"
  docker info >/dev/null 2>&1 || die "Le démon Docker ne répond pas (démarré ? utilisateur dans le groupe « docker » ?)."
  need_cmd curl    "Installer curl (apt install curl)."
  need_cmd openssl "Installer openssl : il génère les secrets de développement."

  local version
  version="$(docker compose version --short 2>/dev/null | sed 's/^v//')"
  if [ -n "${version}" ] && [ "$(printf '%s\n%s\n' "2.24.0" "${version}" | sort -V | head -n 1)" != "2.24.0" ]; then
    die "Docker Compose ${version} est trop ancien : la surcharge docker-compose.dev.yml exige >= 2.24.0 (étiquette !override)."
  fi
  log_ok "docker $(docker --version | sed 's/Docker version //; s/,.*//'), compose ${version:-?}"

  if [ "${INFRA_ONLY}" -eq 0 ]; then
    local mem_bytes
    mem_bytes="$(docker info --format '{{.MemTotal}}' 2>/dev/null || echo 0)"
    if [ "${mem_bytes}" -gt 0 ] && [ "${mem_bytes}" -lt 7000000000 ]; then
      log_warn "Docker dispose de $((mem_bytes / 1024 / 1024)) Mo : la pile complète (12 JVM) demande ~8 Go. Risque d'OOM-kill ; essayer --infra-only."
    fi
  fi

  check_ports
}

# Un port occupé par NOTRE pile (relance) est normal ; occupé par autre chose, c'est un conflit.
check_ports() {
  local ports=("$(dev_port DB_PORT)" "$(dev_port REDIS_PORT)" "$(dev_port MINIO_PORT)" \
               "$(dev_port MINIO_CONSOLE_PORT)" "$(dev_port MAILHOG_SMTP_PORT)" "$(dev_port MAILHOG_UI_PORT)")
  local entry
  if [ "${INFRA_ONLY}" -eq 0 ]; then
    for entry in "${SERVICES_TABLE[@]}"; do
      local rest="${entry#*|}"
      ports+=("${rest%%|*}")
    done
  fi

  local ours conflicts=() p
  ours="$(docker ps --filter "label=com.docker.compose.project=${PROJECT_NAME}" --format '{{.Ports}}' 2>/dev/null || true)"
  for p in "${ports[@]}"; do
    if port_listening "${p}" && ! grep -qE ":${p}->" <<<"${ours}"; then
      conflicts+=("${p}")
    fi
  done
  if [ ${#conflicts[@]} -gt 0 ]; then
    log_err "Ports déjà utilisés sur cette machine : ${conflicts[*]}"
    log_info "Identifier le processus : ss -ltnp | grep -E ':(${conflicts[*]// /|})\\b'"
    log_info "Ne rien arrêter : changer le port publié dans .env (DB_PORT, REDIS_PORT, MINIO_PORT, MINIO_CONSOLE_PORT,"
    log_info "MAILHOG_SMTP_PORT, MAILHOG_UI_PORT, GATEWAY_PORT, AUTH_PORT, STUDY_PORT... voir .env.dev.example), puis relancer."
    exit 1
  fi
  log_ok "ports libres (${#ports[@]} vérifiés)"
}

# ── 2. Fichier .env ──────────────────────────────────────────────────────────
rand_b64() { openssl rand -base64 48 | tr -d '\n'; }
rand_hex() { openssl rand -hex "$1"; }

# Hash BCrypt (coût 12) d'un secret : htpasswd, sinon python3+bcrypt, sinon un conteneur httpd jetable.
bcrypt_hash() {
  local secret="$1" out=""
  if command -v htpasswd >/dev/null 2>&1; then
    out="$(htpasswd -bnBC 12 '' "${secret}" | tr -d ':\n')"
  elif python3 -c 'import bcrypt' >/dev/null 2>&1; then
    out="$(python3 -c 'import bcrypt,sys; print(bcrypt.hashpw(sys.argv[1].encode(), bcrypt.gensalt(12)).decode(), end="")' "${secret}")"
  else
    log_info "htpasswd et python3-bcrypt absents : calcul du hash BCrypt dans un conteneur httpd:2.4-alpine jetable"
    out="$(docker run --rm httpd:2.4-alpine htpasswd -bnBC 12 '' "${secret}" | tr -d ':\n')"
  fi
  out="$(printf '%s' "${out}" | sed 's/^\$2y\$/$2a$/')"
  case "${out}" in
    '$2a$'*|'$2b$'*) printf '%s' "${out}" ;;
    *) die "Impossible de calculer le hash BCrypt du secret de service (installer apache2-utils : sudo apt install apache2-utils)." ;;
  esac
}

# env_set_quoted <CLÉ> <valeur> : remplace la ligne CLÉ=... par CLÉ='valeur' (guillemets simples = littéral pour compose)
env_set_quoted() {
  local key="$1" value="$2" tmp="${ENV_FILE}.tmp.$$"
  NEWV="${value}" awk -v k="${key}=" 'index($0, k) == 1 { printf "%s\047%s\047\n", k, ENVIRON["NEWV"]; next } { print }' \
    "${ENV_FILE}" > "${tmp}"
  chmod 600 "${tmp}"
  mv "${tmp}" "${ENV_FILE}"
}

create_env_file() {
  [ -f "${ENV_TEMPLATE}" ] || die "Modèle ${ENV_TEMPLATE} introuvable."
  log_info ".env absent : création depuis .env.dev.example avec des secrets de développement générés"
  local tmp="${ENV_FILE}.tmp.$$" line
  : > "${tmp}"
  chmod 600 "${tmp}"
  while IFS= read -r line || [ -n "${line}" ]; do
    case "${line}" in
      *=__GEN_B64__)   line="${line%%=*}=$(rand_b64)" ;;
      *=__GEN_HEX32__) line="${line%%=*}=$(rand_hex 16)" ;;
      *=__GEN_HEX24__) line="${line%%=*}=$(rand_hex 12)" ;;
    esac
    printf '%s\n' "${line}" >> "${tmp}"
  done < "${ENV_TEMPLATE}"
  mv "${tmp}" "${ENV_FILE}"

  local client
  for client in BATCH EXCHANGE; do
    env_set_quoted "${client}_CLIENT_SECRET_HASH" "$(bcrypt_hash "$(env_get "${client}_CLIENT_SECRET")")"
  done
  log_ok ".env créé (droits 600, ignoré par git) — secrets de développement uniquement"
}

validate_env_file() {
  local required=(DB_PASSWORD REDIS_PASSWORD MINIO_SECRET_KEY)
  if [ "${INFRA_ONLY}" -eq 0 ]; then
    required+=(JWT_SECRET EXCHANGE_JWT_SECRET PHARMACY_ENCRYPTION_KEY BILLING_SECRET_KEY
               CLINITRAK_BOOTSTRAP_ADMIN_EMAIL CLINITRAK_BOOTSTRAP_ADMIN_PASSWORD
               BATCH_CLIENT_SECRET BATCH_CLIENT_SECRET_HASH EXCHANGE_CLIENT_SECRET EXCHANGE_CLIENT_SECRET_HASH)
  fi
  local missing=() key
  for key in "${required[@]}"; do
    [ -n "$(env_get "${key}")" ] || missing+=("${key}")
  done
  if [ ${#missing[@]} -gt 0 ]; then
    log_err ".env existant mais incomplet pour la pile de développement : ${missing[*]}"
    log_info "Soit compléter .env d'après .env.dev.example, soit le sauvegarder/supprimer pour le régénérer."
    log_info "(.env.example est conçu pour des services lancés depuis l'IDE : il ne suffit pas à la pile docker.)"
    exit 1
  fi
  if [ "${INFRA_ONLY}" -eq 0 ]; then
    local name bytes
    for name in JWT_SECRET EXCHANGE_JWT_SECRET; do
      bytes="$(printf '%s' "$(env_get "${name}")" | base64 -d 2>/dev/null | wc -c || true)"
      if [ "${bytes:-0}" -lt 32 ]; then
        die "${name} doit être du Base64 valide d'au moins 32 octets (les services le décodent en Base64). Régénérer : openssl rand -base64 48"
      fi
    done
    if [ "$(env_get MAIL_HOST mailhog)" != "mailhog" ]; then
      log_warn "MAIL_HOST=$(env_get MAIL_HOST) : les conteneurs ne joindront pas MailHog (attendu : mailhog)."
    fi
  fi
}

prepare_env() {
  log_step "Configuration (.env)"
  if [ ! -f "${ENV_FILE}" ]; then
    create_env_file
  else
    log_ok ".env existant conservé"
  fi
  validate_env_file
}

# ── 3. Images ────────────────────────────────────────────────────────────────
build_images() {
  local to_build=() entry svc
  for entry in "${SERVICES_TABLE[@]}"; do
    svc="${entry%%|*}"
    if [ "${FORCE_BUILD}" -eq 1 ] || ! docker image inspect "${PROJECT_NAME}-${svc}" >/dev/null 2>&1; then
      to_build+=("${svc}")
    fi
  done
  if [ ${#to_build[@]} -eq 0 ]; then
    log_ok "images déjà construites (utiliser --build pour les reconstruire)"
    return
  fi
  local par
  par="$(env_get DEV_BUILD_PARALLEL 3)"
  [[ "${par}" =~ ^[1-9][0-9]*$ ]] || par=3
  log_info "${#to_build[@]} image(s) à construire, ${par} à la fois (Maven compile chaque service : prévoir 10 à 30 minutes la première fois)"
  local i=0
  while [ "${i}" -lt "${#to_build[@]}" ]; do
    local batch=("${to_build[@]:i:par}")
    log_info "build : ${batch[*]}"
    compose build "${batch[@]}" || die "Échec de la construction de : ${batch[*]}. Relancer avec --build après correction."
    i=$((i + par))
  done
}

# ── 4. Attente de santé ──────────────────────────────────────────────────────
wait_infra() {
  local deadline=$((SECONDS + 180)) svc state
  local pending=(postgres redis)
  while [ ${#pending[@]} -gt 0 ]; do
    local still=()
    for svc in "${pending[@]}"; do
      state="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "clinitrak-${svc}" 2>/dev/null || echo absent)"
      if [ "${state}" = "healthy" ]; then log_ok "${svc} prêt"; else still+=("${svc}"); fi
    done
    pending=("${still[@]}")
    [ ${#pending[@]} -eq 0 ] && break
    [ "${SECONDS}" -ge "${deadline}" ] && die "Infrastructure non saine après 180 s : ${pending[*]} (voir scripts/dev/logs.sh ${pending[0]})."
    sleep 3
  done
  # MinIO et MailHog : contrôle HTTP (l'image MinIO récente n'embarque plus « mc », donc pas de healthcheck fiable)
  local probe name url tries
  for probe in "minio|http://127.0.0.1:$(dev_port MINIO_PORT)/minio/health/live" "mailhog|http://127.0.0.1:$(dev_port MAILHOG_UI_PORT)/"; do
    name="${probe%%|*}"; url="${probe#*|}"; tries=0
    until http_up "${url}"; do
      tries=$((tries + 1))
      [ "${tries}" -ge 30 ] && die "${name} ne répond pas sur ${url} (voir scripts/dev/logs.sh ${name})."
      sleep 2
    done
    log_ok "${name} prêt"
  done
}

wait_services() {
  local deadline=$((SECONDS + TIMEOUT)) entry svc rest port path state restarts
  declare -A ready=()
  log_info "délai maximal : ${TIMEOUT} s ; démarrage typique : 3 à 6 minutes une fois les images construites"
  while :; do
    local remaining=()
    for entry in "${SERVICES_TABLE[@]}"; do
      svc="${entry%%|*}"; rest="${entry#*|}"; port="${rest%%|*}"; path="${rest#*|}"
      [ -n "${ready[${svc}]:-}" ] && continue
      state="$(container_state "${svc}")"
      restarts="$(docker inspect -f '{{.RestartCount}}' "${svc}" 2>/dev/null || echo 0)"
      if [ "${state}" = "exited" ] || [ "${state}" = "dead" ] || { [ "${state}" = "restarting" ] && [ "${restarts}" -ge 3 ]; }; then
        log_err "${svc} s'est arrêté (état : ${state}, redémarrages : ${restarts}). Dernières lignes :"
        compose logs --no-color --tail 40 "${svc}" >&2 || true
        die "Corriger la cause puis relancer. Causes fréquentes : migration Liquibase en échec (voir docs/deployment/dev-local.md, Dépannage), mot de passe de base différent d'un ancien volume (scripts/dev/down.sh --reset), mémoire."
      fi
      if http_up "http://127.0.0.1:${port}${path}"; then
        ready["${svc}"]=1
        log_ok "${svc} prêt (:${port})"
      else
        remaining+=("${svc}")
      fi
    done
    [ ${#remaining[@]} -eq 0 ] && return 0
    if [ "${SECONDS}" -ge "${deadline}" ]; then
      log_err "Délai de ${TIMEOUT} s dépassé ; services non prêts : ${remaining[*]}"
      log_info "Diagnostic : scripts/dev/status.sh puis scripts/dev/logs.sh ${remaining[0]}"
      log_info "Machine lente : relancer avec --timeout 1800 (la pile continue de démarrer en arrière-plan)."
      exit 1
    fi
    sleep 5
  done
}

print_summary() {
  log_step "CliniTrak est prêt"
  cat <<EOF
  Gateway (API)    http://localhost:$(dev_port GATEWAY_PORT)
  Frontend         lancer scripts/dev/frontend.sh  ->  http://localhost:$(dev_port FRONTEND_PORT)
  MailHog          http://localhost:$(dev_port MAILHOG_UI_PORT)   (SMTP localhost:$(dev_port MAILHOG_SMTP_PORT))
  MinIO (console)  http://localhost:$(dev_port MINIO_CONSOLE_PORT)
  Swagger          http://localhost:$(dev_port AUTH_PORT)/swagger-ui.html (auth) ; autres services : http://localhost:<port>/swagger-ui.html

  Suite : scripts/dev/status.sh | scripts/dev/logs.sh <service> | scripts/dev/down.sh
EOF
}

# ── Programme principal ──────────────────────────────────────────────────────
cd "${ROOT_DIR}"
check_prerequisites
prepare_env
refresh_services

if [ "${INFRA_ONLY}" -eq 1 ]; then
  log_step "Démarrage de l'infrastructure seule"
  compose up -d "${INFRA_SERVICES[@]}" || die "Échec du démarrage de l'infrastructure."
  wait_infra
  log_step "Infrastructure prête"
  cat <<EOF
  PostgreSQL  localhost:$(dev_port DB_PORT)   (utilisateur $(env_get DB_USER clinitrak), bases clinitrak_*)
  Redis       localhost:$(dev_port REDIS_PORT) (mot de passe requis)
  MinIO       http://localhost:$(dev_port MINIO_PORT) (console :$(dev_port MINIO_CONSOLE_PORT))
  MailHog     SMTP localhost:$(dev_port MAILHOG_SMTP_PORT), interface http://localhost:$(dev_port MAILHOG_UI_PORT)

  Variables d'environnement pour un service lancé depuis l'IDE / mvn :
      eval "\$(scripts/dev/host-env.sh)"
  Détails : docs/deployment/dev-local.md (« Lancer un service seul »).
EOF
  exit 0
fi

log_step "Images"
build_images

log_step "Démarrage de la pile"
if ! compose up -d; then
  log_err "docker compose up a échoué (souvent : un service dépendant n'est pas devenu sain)."
  compose ps >&2 || true
  die "Voir scripts/dev/logs.sh <service> ; relancer scripts/dev/up.sh après correction."
fi

log_step "Attente de la santé des services"
wait_services
print_summary

if [ "${RUN_SEED}" -eq 1 ]; then
  log_step "Données de recette"
  "${DEV_DIR}/seed.sh"
else
  log_info "Données de recette non chargées (--no-seed) : scripts/dev/seed.sh"
fi
