#!/usr/bin/env bash
# =============================================================================
# seed.sh — charge les données de recette dans une pile CliniTrak locale (non interactif, idempotent)
#
# Ce que fait le script, uniquement par l'API réelle (via la gateway) :
#   1. se connecte en SUPER_ADMIN (compte amorcé par auth-service, voir .env : CLINITRAK_BOOTSTRAP_*) ;
#   2. active pour le tenant « saintluc » les modules de la recette (PUT /api/v1/tenants/{id}/modules/{code}) ;
#   3. crée un compte par rôle de la recette (POST /api/v1/auth/register), <clé>@dev.clinitrak.local ;
#   3 bis. renseigne les paramètres de facturation du tenant (vendeur, TVA, rôle à prévenir = CTC_COFI) s'ils manquent ;
#   4. vérifie que chaque compte peut se connecter et reçoit les modules attendus ;
#   5. écrit scripts/dev/.generated/dev-accounts.json et dev-accounts.env pour les tests Playwright.
#
# Relançable : un compte ou un module déjà présent est constaté, jamais dupliqué. Le script ne touche pas à la base
# directement et n'a besoin que de curl et jq.
#
# Variables (toutes facultatives ; défauts lus dans .env puis valeurs de développement) :
#   API_URL                 gateway                 (défaut http://localhost:<GATEWAY_PORT de .env>, 18080)
#   BASE_URL                frontend                (défaut http://localhost:<FRONTEND_PORT>, 4200)
#   MAILHOG_URL             interface MailHog       (défaut http://localhost:<MAILHOG_UI_PORT>, 18025)
#   TENANT_SLUG             tenant de recette       (défaut CLINITRAK_BOOTSTRAP_TENANT_SLUG ou saintluc)
#   DEV_ADMIN_EMAIL / DEV_ADMIN_PASSWORD   SUPER_ADMIN (défaut : CLINITRAK_BOOTSTRAP_ADMIN_* de .env)
#   DEV_ACCOUNTS_PASSWORD   mot de passe commun des comptes créés (défaut CLINITRAK_DEV_PASSWORD de .env)
#   DEV_MODULES             codes à activer, séparés par des espaces, parents avant enfants
#   DEV_READY_TIMEOUT       attente de la gateway en secondes (défaut 180)
# =============================================================================
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

need_cmd curl "Installer curl (apt install curl)."
need_cmd jq   "Installer jq (apt install jq)."

API_URL="${API_URL:-http://localhost:$(dev_port GATEWAY_PORT)}"
BASE_URL="${BASE_URL:-http://localhost:$(dev_port FRONTEND_PORT)}"
MAILHOG_URL="${MAILHOG_URL:-http://localhost:$(dev_port MAILHOG_UI_PORT)}"
TENANT_SLUG="${TENANT_SLUG:-$(env_get CLINITRAK_BOOTSTRAP_TENANT_SLUG saintluc)}"
ADMIN_EMAIL="${DEV_ADMIN_EMAIL:-$(env_get CLINITRAK_BOOTSTRAP_ADMIN_EMAIL super_admin@dev.clinitrak.local)}"
ADMIN_PASSWORD="${DEV_ADMIN_PASSWORD:-$(env_get CLINITRAK_BOOTSTRAP_ADMIN_PASSWORD)}"
# Défaut de DÉVELOPPEMENT, public et documenté (docs/deployment/dev-local.md) : jamais en recette partagée ni en production.
ACCOUNTS_PASSWORD="${DEV_ACCOUNTS_PASSWORD:-$(env_get CLINITRAK_DEV_PASSWORD 'Dev@Clinitrak2026!')}"
# Le formulaire de connexion déduit le tenant du domaine de l'e-mail (x@saintluc.… -> « saintluc ») : le domaine porte donc le slug du tenant
EMAIL_DOMAIN="${TENANT_SLUG}.clinitrak.local"
READY_TIMEOUT="${DEV_READY_TIMEOUT:-180}"
MINIO_CONSOLE_URL="http://localhost:$(dev_port MINIO_CONSOLE_PORT)"

# Modules de la recette : STUDY est absorbé par CTC (absent du catalogue, ignoré s'il est demandé) ;
# les sous-modules CTC_* ouvrent les routes patients, monitoring, qualité, finances, statistiques et trial desk.
read -r -a MODULES <<<"${DEV_MODULES:-CTC CTC_PATIENTS CTC_MONITORING CTC_QUALITY CTC_FINANCE CTC_STATISTICS CTC_TRIALDESK ETHICS PHARMACY BILLING DOCUMENT EXCHANGE CUSTOM_FIELDS}"
# Modules indispensables à la recette de bout en bout : leur absence dans le jeton est une anomalie
REQUIRED_MODULES=(CTC ETHICS PHARMACY BILLING DOCUMENT)

# clé | rôle (nom exact accepté par /register, V2 et V6 d'auth-service) | prénom | nom
ACCOUNTS=(
  "admin_tenant|ROLE_ADMIN_TENANT|Alice|Administrateur"
  "ctc_pm|ROLE_CTC_PM|Camille|ProjectManager"
  "ctc_manager|ROLE_CTC_MANAGER|Charles|ResponsableCTC"
  "ctc_coordinator|ROLE_CTC_COORDINATOR|Coralie|CoordinationTerrain"
  "ctc_cofi|ROLE_CTC_COFI|Corinne|CoordinationFinanciere"
  "ce_secretary|ROLE_CE_SECRETARY|Elise|SecretariatCE"
  "ce_coordinator|ROLE_CE_COORDINATOR|Emile|CoordinationCE"
  "ce_member|ROLE_CE_MEMBER|Eva|MembreCE"
  "pharmacist|ROLE_PHARMACIST|Paul|Pharmacien"
  "investigator|ROLE_INVESTIGATOR|Ines|Investigatrice"
)

FAILURES=0
HTTP_STATUS=""
HTTP_BODY=""

# api <MÉTHODE> <chemin> [corps JSON] [jeton] : renseigne HTTP_STATUS et HTTP_BODY (jamais d'arrêt sur erreur HTTP).
# Le corps passe par l'entrée standard pour ne pas apparaître dans la liste des processus.
api() {
  local method="$1" path="$2" body="${3:-}" token="${4:-}" out attempt
  local args=(-sS -m 30 -X "${method}" -H "Accept: application/json" -H "X-Tenant-ID: ${TENANT_SLUG}" -w $'\n%{http_code}')
  [ -n "${token}" ] && args+=(-H "Authorization: Bearer ${token}")
  for attempt in 1 2 3; do
    if [ -n "${body}" ]; then
      out="$(curl "${args[@]}" -H "Content-Type: application/json" --data-binary @- "${API_URL}${path}" <<<"${body}" 2>&1)" || out=$'\n000'
    else
      out="$(curl "${args[@]}" "${API_URL}${path}" 2>&1)" || out=$'\n000'
    fi
    HTTP_STATUS="${out##*$'\n'}"
    HTTP_BODY="${out%$'\n'*}"
    case "${HTTP_STATUS}" in
      000|429|502|503|504) sleep $((attempt * 3)) ;;
      *) return 0 ;;
    esac
  done
  return 0
}

problem_detail() { jq -r '.detail // .message // .title // empty' <<<"${HTTP_BODY}" 2>/dev/null || true; }

wait_gateway() {
  log_info "attente de la gateway (${API_URL}) — au plus ${READY_TIMEOUT} s"
  local deadline=$((SECONDS + READY_TIMEOUT))
  until http_up "${API_URL}/api/v1/auth/health"; do
    if [ "${SECONDS}" -ge "${deadline}" ]; then
      die "La gateway ne répond pas sur ${API_URL}. La pile est-elle démarrée ? Lancer scripts/dev/up.sh (état : scripts/dev/status.sh)."
    fi
    sleep 3
  done
  log_ok "gateway et auth-service joignables"
}

# login <email> <mot de passe> : HTTP_STATUS 200 et HTTP_BODY = LoginResponse si succès
login() {
  api POST /api/v1/auth/login "$(jq -nc --arg e "$1" --arg p "$2" '{email: $e, password: $p}')"
}

# ── 1. SUPER_ADMIN ───────────────────────────────────────────────────────────
login_admin() {
  log_step "Connexion SUPER_ADMIN"
  [ -n "${ADMIN_PASSWORD}" ] || die "Mot de passe SUPER_ADMIN inconnu : renseigner CLINITRAK_BOOTSTRAP_ADMIN_PASSWORD dans .env ou DEV_ADMIN_PASSWORD."
  login "${ADMIN_EMAIL}" "${ADMIN_PASSWORD}"
  if [ "${HTTP_STATUS}" != "200" ]; then
    log_err "Connexion de ${ADMIN_EMAIL} refusée (HTTP ${HTTP_STATUS}) : $(problem_detail)"
    log_info "Le SUPER_ADMIN n'est créé qu'au PREMIER démarrage d'auth-service, et seulement si aucun SUPER_ADMIN n'existe."
    log_info "Si .env a changé depuis : repartir d'une base neuve (scripts/dev/down.sh --reset) ou fournir DEV_ADMIN_EMAIL / DEV_ADMIN_PASSWORD."
    log_info "Vérifier aussi que auth-service a bien reçu CLINITRAK_BOOTSTRAP_* : scripts/dev/logs.sh auth"
    exit 1
  fi
  ADMIN_TOKEN="$(jq -r '.accessToken' <<<"${HTTP_BODY}")"
  log_ok "connecté : ${ADMIN_EMAIL}"
}

# ── 2. Tenant et modules ─────────────────────────────────────────────────────
resolve_tenant() {
  api GET /api/v1/tenants "" "${ADMIN_TOKEN}"
  [ "${HTTP_STATUS}" = "200" ] || die "GET /api/v1/tenants refusé (HTTP ${HTTP_STATUS}) : $(problem_detail)"
  TENANT_ID="$(jq -r --arg s "${TENANT_SLUG}" '[.[] | select(.slug == $s)][0].id // empty' <<<"${HTTP_BODY}")"
  if [ -z "${TENANT_ID}" ]; then
    die "Tenant « ${TENANT_SLUG} » introuvable. Tenants présents : $(jq -r '[.[].slug] | join(", ")' <<<"${HTTP_BODY}"). Le tenant saintluc est créé par la migration V2 d'auth-service."
  fi
  log_ok "tenant ${TENANT_SLUG} (${TENANT_ID})"
}

activate_modules() {
  log_step "Modules du tenant ${TENANT_SLUG}"
  api GET /api/v1/modules "" "${ADMIN_TOKEN}"
  [ "${HTTP_STATUS}" = "200" ] || die "GET /api/v1/modules refusé (HTTP ${HTTP_STATUS}) : $(problem_detail)"
  local catalog code
  catalog="$(jq -r '.[] | select(.active) | .code' <<<"${HTTP_BODY}")"
  DEPLOYMENT_MODE="SAAS"
  for code in "${MODULES[@]}"; do
    if ! grep -qx "${code}" <<<"${catalog}"; then
      log_warn "module ${code} absent du catalogue : ignoré (STUDY est absorbé par CTC)"
      continue
    fi
    api PUT "/api/v1/tenants/${TENANT_ID}/modules/${code}" '{"active":true}' "${ADMIN_TOKEN}"
    case "${HTTP_STATUS}" in
      200) log_ok "${code} activé" ;;
      409)
        DEPLOYMENT_MODE="ON_PREMISE"
        log_warn "mode ON_PREMISE : les droits viennent de la licence, aucun module activé par l'API ($(problem_detail))"
        break ;;
      *)
        log_err "${code} : HTTP ${HTTP_STATUS} — $(problem_detail)"
        FAILURES=$((FAILURES + 1)) ;;
    esac
  done
  api GET "/api/v1/tenants/${TENANT_ID}/modules" "" "${ADMIN_TOKEN}"
  if [ "${HTTP_STATUS}" = "200" ]; then
    EFFECTIVE_MODULES="$(jq -c '[.[] | select(.effective) | .moduleCode] | sort' <<<"${HTTP_BODY}")"
  else
    EFFECTIVE_MODULES="[]"
    log_warn "lecture des modules effectifs impossible (HTTP ${HTTP_STATUS})"
  fi
  log_info "modules effectifs : $(jq -r 'join(", ")' <<<"${EFFECTIVE_MODULES}")"
}

# ── 3. Comptes ───────────────────────────────────────────────────────────────
declare -A CREATION_STATUS=()

create_accounts() {
  log_step "Comptes de recette (${#ACCOUNTS[@]})"
  local entry key role first last email body
  for entry in "${ACCOUNTS[@]}"; do
    IFS='|' read -r key role first last <<<"${entry}"
    email="${key}@${EMAIL_DOMAIN}"
    body="$(jq -nc --arg e "${email}" --arg p "${ACCOUNTS_PASSWORD}" --arg f "${first}" --arg l "${last}" --arg r "${role}" \
      '{email: $e, password: $p, firstName: $f, lastName: $l, roleName: $r}')"
    api POST /api/v1/auth/register "${body}" "${ADMIN_TOKEN}"
    if [ "${HTTP_STATUS}" = "201" ] || [ "${HTTP_STATUS}" = "200" ]; then
      CREATION_STATUS["${key}"]="créé"
      log_ok "${role} -> ${email} créé"
    elif grep -qi "existe déjà" <<<"$(problem_detail)"; then
      CREATION_STATUS["${key}"]="existant"
      log_info "${role} -> ${email} existe déjà"
    else
      CREATION_STATUS["${key}"]="ÉCHEC"
      log_err "${role} -> ${email} : HTTP ${HTTP_STATUS} — $(problem_detail)"
      FAILURES=$((FAILURES + 1))
    fi
  done
}

# ── 3 bis. Paramètres de facturation du tenant ───────────────────────────────
# Mêmes valeurs que e2e/tests/06-facturation.spec.ts (C3.1). Une valeur déjà saisie n'est jamais écrasée, sauf « rôle à
# prévenir » qui doit désigner CTC_COFI ; rien n'est écrit si les paramètres sont déjà conformes (idempotent).
configure_billing_settings() {
  log_step "Paramètres de facturation du tenant ${TENANT_SLUG}"
  local defaults merged
  defaults='{"sellerName":"CliniTrak Recette","sellerAddress":"Avenue Hippocrate 10, 1200 Bruxelles","sellerVat":"BE0123456789","structuredCommunication":false}'
  api GET /api/v1/billing/settings "" "${ADMIN_TOKEN}"
  case "${HTTP_STATUS}" in
    200) merged="$(jq -c --argjson d "${defaults}" '$d * . * {draftNotificationRole: "ROLE_CTC_COFI"}' <<<"${HTTP_BODY}")"
         if jq -e '.draftNotificationRole == "ROLE_CTC_COFI" and (.sellerVat // "") != ""' <<<"${HTTP_BODY}" >/dev/null; then
           log_info "paramètres de facturation déjà conformes"
           return 0
         fi ;;
    204) merged="$(jq -c '. + {draftNotificationRole: "ROLE_CTC_COFI"}' <<<"${defaults}")" ;;
    *) log_warn "paramètres de facturation non lisibles (HTTP ${HTTP_STATUS}) : module BILLING actif ? $(problem_detail)"
       FAILURES=$((FAILURES + 1))
       return 0 ;;
  esac
  api PUT /api/v1/billing/settings "${merged}" "${ADMIN_TOKEN}"
  if [ "${HTTP_STATUS}" = "200" ]; then
    log_ok "paramètres de facturation enregistrés (rôle à prévenir : CTC_COFI)"
  else
    log_err "paramètres de facturation refusés (HTTP ${HTTP_STATUS}) : $(problem_detail)"
    FAILURES=$((FAILURES + 1))
  fi
}

# ── 3 bis. Destinations d'échange ────────────────────────────────────────────
# Pharmacie et facturation sont inactives par défaut : on les ouvre au portail pour la recette. Idempotent : rien n'est écrit si
# elles sont déjà actives.
configure_exchange_destinations() {
  log_step "Destinations d'échange du tenant ${TENANT_SLUG}"
  local code id body
  api GET /api/v1/exchange/admin/destinations "" "${ADMIN_TOKEN}"
  if [ "${HTTP_STATUS}" != "200" ]; then
    log_warn "destinations non lisibles (HTTP ${HTTP_STATUS}) : module EXCHANGE actif ? $(problem_detail)"
    FAILURES=$((FAILURES + 1))
    return 0
  fi
  local list="${HTTP_BODY}"
  for code in PHARMACY BILLING; do
    if jq -e --arg c "${code}" '.[] | select(.code == $c and .active)' <<<"${list}" >/dev/null; then
      log_info "destination ${code} déjà active"
      continue
    fi
    id="$(jq -r --arg c "${code}" '.[] | select(.code == $c) | .id' <<<"${list}")"
    body="$(jq -c --arg c "${code}" '.[] | select(.code == $c) | {label, description, recipientRoles, sortOrder, active: true}' <<<"${list}")"
    if [ -z "${id}" ]; then
      log_warn "destination ${code} introuvable"
      FAILURES=$((FAILURES + 1))
      continue
    fi
    api PUT "/api/v1/exchange/admin/destinations/${id}" "${body}" "${ADMIN_TOKEN}"
    if [ "${HTTP_STATUS}" = "200" ]; then
      log_ok "destination ${code} activée"
    else
      log_err "destination ${code} refusée (HTTP ${HTTP_STATUS}) : $(problem_detail)"
      FAILURES=$((FAILURES + 1))
    fi
  done
}

# ── 4. Vérification par connexion réelle ─────────────────────────────────────
declare -A LOGIN_STATUS=()
ACCOUNTS_JSON="{}"

verify_accounts() {
  log_step "Vérification des connexions"
  local entry key role first last email payload modules missing m
  for entry in "${ACCOUNTS[@]}"; do
    IFS='|' read -r key role first last <<<"${entry}"
    email="${key}@${EMAIL_DOMAIN}"
    LOGIN_STATUS["${key}"]="échec"
    login "${email}" "${ACCOUNTS_PASSWORD}"
    if [ "${HTTP_STATUS}" != "200" ]; then
      log_err "${email} : connexion refusée (HTTP ${HTTP_STATUS}) — un compte existant avec un autre mot de passe ? (scripts/dev/down.sh --reset)"
      FAILURES=$((FAILURES + 1))
    elif ! jq -e --arg r "${role}" '.user.roles | index($r)' <<<"${HTTP_BODY}" >/dev/null; then
      log_err "${email} : le rôle ${role} n'est pas porté par le compte ($(jq -c '.user.roles' <<<"${HTTP_BODY}"))"
      FAILURES=$((FAILURES + 1))
    else
      LOGIN_STATUS["${key}"]="ok"
      payload="$(jwt_payload "$(jq -r '.accessToken' <<<"${HTTP_BODY}")")"
      modules="$(jq -c '.modules // []' <<<"${payload}" 2>/dev/null || echo '[]')"
      missing=""
      if [ "${DEPLOYMENT_MODE}" = "SAAS" ]; then
        for m in "${REQUIRED_MODULES[@]}"; do
          jq -e --arg m "${m}" 'index($m)' <<<"${modules}" >/dev/null || missing="${missing} ${m}"
        done
      fi
      if [ -n "${missing}" ]; then
        log_warn "${email} : modules absents du jeton :${missing}"
      else
        log_ok "${email} connecté (modules du jeton : $(jq -r 'length' <<<"${modules}"))"
      fi
    fi
    ACCOUNTS_JSON="$(jq -c --arg k "${key}" --arg e "${email}" --arg p "${ACCOUNTS_PASSWORD}" --arg r "${role}" \
      --arg f "${first}" --arg l "${last}" --arg v "${LOGIN_STATUS[${key}]}" \
      '. + {($k): {email: $e, password: $p, role: $r, firstName: $f, lastName: $l, loginVerified: ($v == "ok")}}' <<<"${ACCOUNTS_JSON}")"
  done
  # Le SUPER_ADMIN est déjà vérifié par la connexion de l'étape 1
  ACCOUNTS_JSON="$(jq -c --arg e "${ADMIN_EMAIL}" --arg p "${ADMIN_PASSWORD}" \
    '. + {super_admin: {email: $e, password: $p, role: "ROLE_SUPER_ADMIN", firstName: "Super", lastName: "Admin", loginVerified: true}}' <<<"${ACCOUNTS_JSON}")"
}

# ── 5. Fichiers pour les tests Playwright ────────────────────────────────────
write_generated_files() {
  log_step "Fichiers pour les tests e2e"
  mkdir -p "${GENERATED_DIR}"
  local json_tmp="${GENERATED_DIR}/dev-accounts.json.tmp.$$" env_tmp="${GENERATED_DIR}/dev-accounts.env.tmp.$$"
  local now
  now="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

  jq -n --arg now "${now}" --arg base "${BASE_URL}" --arg api "${API_URL}" --arg mh "${MAILHOG_URL}" \
    --arg minio "${MINIO_CONSOLE_URL}" --arg tid "${TENANT_ID}" --arg slug "${TENANT_SLUG}" \
    --arg mode "${DEPLOYMENT_MODE}" --arg pwd "${ACCOUNTS_PASSWORD}" --arg domain "${EMAIL_DOMAIN}" \
    --argjson modules "${EFFECTIVE_MODULES}" --argjson accounts "${ACCOUNTS_JSON}" '
    {
      schemaVersion: 1,
      generatedAt: $now,
      urls: {baseUrl: $base, apiUrl: $api, mailhogUrl: $mh, mailhogApiUrl: ($mh + "/api/v2"), minioConsoleUrl: $minio},
      tenant: {id: $tid, slug: $slug, header: "X-Tenant-ID"},
      deploymentMode: $mode,
      modules: $modules,
      commonPassword: $pwd,
      accounts: $accounts,
      external: {
        email: ("sponsor@" + $domain),
        password: $pwd,
        created: false,
        note: "Non créé par le seed : le test doit s inscrire via /exchange/register puis valider l e-mail dans MailHog."
      }
    }' > "${json_tmp}"

  {
    echo "# Généré par scripts/dev/seed.sh le ${now} — ne pas committer (dossier ignoré par git)."
    echo "BASE_URL='${BASE_URL}'"
    echo "API_URL='${API_URL}'"
    echo "MAILHOG_URL='${MAILHOG_URL}'"
    echo "TENANT_SLUG='${TENANT_SLUG}'"
    echo "DEV_PASSWORD='${ACCOUNTS_PASSWORD}'"
    jq -r 'to_entries[] | "\(.key | ascii_upcase)_EMAIL='"'"'\(.value.email)'"'"'\n\(.key | ascii_upcase)_PASSWORD='"'"'\(.value.password)'"'"'"' \
      <<<"${ACCOUNTS_JSON}"
  } > "${env_tmp}"

  chmod 600 "${json_tmp}" "${env_tmp}"
  mv "${json_tmp}" "${GENERATED_DIR}/dev-accounts.json"
  mv "${env_tmp}" "${GENERATED_DIR}/dev-accounts.env"
  log_ok "${GENERATED_DIR#"${ROOT_DIR}"/}/dev-accounts.json"
  log_ok "${GENERATED_DIR#"${ROOT_DIR}"/}/dev-accounts.env"
}

print_table() {
  log_step "Récapitulatif"
  printf '  %-15s %-20s %-38s %-11s %s\n' "CLÉ" "RÔLE" "E-MAIL" "COMPTE" "CONNEXION"
  local entry key role first last
  printf '  %-15s %-20s %-38s %-11s %s\n' "super_admin" "ROLE_SUPER_ADMIN" "${ADMIN_EMAIL}" "amorcé" "ok"
  for entry in "${ACCOUNTS[@]}"; do
    IFS='|' read -r key role first last <<<"${entry}"
    printf '  %-15s %-20s %-38s %-11s %s\n' "${key}" "${role#ROLE_}" "${key}@${EMAIL_DOMAIN}" "${CREATION_STATUS[${key}]:-?}" "${LOGIN_STATUS[${key}]:-?}"
  done
  echo ""
  echo "  Mot de passe commun des comptes : ${ACCOUNTS_PASSWORD}   (défaut de développement)"
  echo "  Tenant : ${TENANT_SLUG}   Frontend : ${BASE_URL}   API : ${API_URL}   MailHog : ${MAILHOG_URL}"
  echo "  Modules effectifs : $(jq -r 'join(", ")' <<<"${EFFECTIVE_MODULES}")"
  echo "  Compte externe (sponsor) : à créer par le test via /exchange/register (voir dev-accounts.json)"
}

# ── Programme principal ──────────────────────────────────────────────────────
ADMIN_TOKEN=""
TENANT_ID=""
DEPLOYMENT_MODE="SAAS"
EFFECTIVE_MODULES="[]"

wait_gateway
login_admin
resolve_tenant
activate_modules
create_accounts
configure_billing_settings
configure_exchange_destinations
verify_accounts
write_generated_files
print_table

if [ "${FAILURES}" -gt 0 ]; then
  log_err "${FAILURES} anomalie(s) : relire les messages ci-dessus ; le seed est relançable sans risque."
  exit 1
fi
log_ok "Données de recette prêtes."
