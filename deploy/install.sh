#!/usr/bin/env bash
# ============================================================
# CliniTrak — installation d'un bundle (socle + modules achetés)
#
#   ./install.sh <ethics|pharmacy|ctc|full> [--mode SAAS|ON_PREMISE] [--license <fichier>]
#                [--public-key <fichier|valeur>] [--force] [--no-start]
#                [--dry-run <répertoire>]
#
# Génère deploy/.env (secrets aléatoires, permissions 600), importe la licence puis lance le bundle.
# --dry-run <rép> : génère seulement <rép>/.env, sans appeler docker (tests).
# ============================================================
set -euo pipefail

# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

BCRYPT_COST=12
MIN_DISK_GB="${CLINITRAK_MIN_DISK_GB:-10}"

usage() { sed -n '2,11p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

BUNDLE_ARG=""; MODE="ON_PREMISE"; LICENSE_SRC=""; PUBLIC_KEY="${CLINITRAK_LICENSE_PUBLIC_KEY:-}"
FORCE=0; NO_START=0; DRY_RUN_DIR=""

while [ $# -gt 0 ]; do
  case "$1" in
    ethics|pharmacy|ctc|full) BUNDLE_ARG="$1" ;;
    --mode)       [ $# -ge 2 ] || die "--mode attend SAAS ou ON_PREMISE"; MODE="$2"; shift ;;
    --license)    [ $# -ge 2 ] || die "--license attend un fichier"; LICENSE_SRC="$2"; shift ;;
    --public-key) [ $# -ge 2 ] || die "--public-key attend un fichier ou une valeur"; PUBLIC_KEY="$2"; shift ;;
    --force)      FORCE=1 ;;
    --no-start)   NO_START=1 ;;
    --dry-run)    [ $# -ge 2 ] || die "--dry-run attend un répertoire"; DRY_RUN_DIR="$2"; shift ;;
    -h|--help)    usage; exit 0 ;;
    *) usage >&2; die "argument inconnu : $1" ;;
  esac
  shift
done

[ -n "$BUNDLE_ARG" ] || { usage >&2; die "bundle requis (ethics, pharmacy, ctc ou full)."; }
case "$MODE" in SAAS|ON_PREMISE) ;; *) die "mode invalide : ${MODE} (SAAS ou ON_PREMISE)." ;; esac
[ -f "${DEPLOY_DIR}/bundles/${BUNDLE_ARG}.env" ] || die "bundle introuvable : bundles/${BUNDLE_ARG}.env"
[ -f "${DEPLOY_DIR}/.env.example" ] || die ".env.example introuvable."
if [ -n "$LICENSE_SRC" ]; then [ -r "$LICENSE_SRC" ] || die "licence illisible : ${LICENSE_SRC}"; fi

if [ -n "$DRY_RUN_DIR" ]; then
  mkdir -p "$DRY_RUN_DIR"
  TARGET_DIR="$(cd "$DRY_RUN_DIR" && pwd)"
else
  TARGET_DIR="$DEPLOY_DIR"
fi
ENV_FILE="${TARGET_DIR}/.env"

# --- Génération de secrets ------------------------------------------------------

# n caractères alphanumériques aléatoires (pas de caractère spécial : sûr dans un .env et dans une URL).
rand_alnum() {
  local n="$1" s
  s="$(head -c 1024 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')"
  [ "${#s}" -ge "$n" ] || die "entropie insuffisante."
  printf '%s' "${s:0:n}"
}

# n octets aléatoires encodés en Base64 standard, sur une ligne.
rand_base64() { head -c "$1" /dev/urandom | base64 | tr -d '\n'; }

# Hash BCrypt (force 12) du secret lu sur stdin ; le secret n'apparaît jamais dans les arguments.
bcrypt_hash() {
  local out
  if command -v htpasswd >/dev/null 2>&1; then
    out="$(htpasswd -niBC "$BCRYPT_COST" x)" || return 1
  elif command -v python3 >/dev/null 2>&1 && python3 -c 'import bcrypt' >/dev/null 2>&1; then
    out="x:$(python3 -I -c 'import bcrypt,sys; print(bcrypt.hashpw(sys.stdin.buffer.read(), bcrypt.gensalt('"$BCRYPT_COST"')).decode())')" || return 1
  elif [ -z "$DRY_RUN_DIR" ] && command -v docker >/dev/null 2>&1; then
    out="$(docker run --rm -i httpd:2.4-alpine htpasswd -niBC "$BCRYPT_COST" x)" || return 1
  else
    die "aucun outil BCrypt disponible. Installez « apache2-utils » (htpasswd) ou le module Python « bcrypt » (pip install bcrypt), ou Docker."
  fi
  printf '%s' "${out#*:}"
}

# --- Pré-vérifications -----------------------------------------------------------

if [ -f "$ENV_FILE" ] && [ "$FORCE" -ne 1 ]; then
  die "${ENV_FILE} existe déjà : il contient les secrets de l'installation en cours (les écraser rendrait les données chiffrées illisibles). Utilisez --force pour le remplacer (une copie .env.bak-<date> est conservée)."
fi

GATEWAY_PORT="$(env_get "${DEPLOY_DIR}/.env.example" GATEWAY_PORT 8080)"

check_port_free() {
  local port="$1"
  if command -v ss >/dev/null 2>&1; then
    if ss -ltn "sport = :${port}" 2>/dev/null | tail -n +2 | grep -q .; then return 1; fi
  elif (exec 3<>"/dev/tcp/127.0.0.1/${port}") 2>/dev/null; then
    return 1
  fi
  return 0
}

if [ -z "$DRY_RUN_DIR" ]; then
  require_docker
  if ! check_port_free "$GATEWAY_PORT"; then
    # Réinstallation (--force) sur une pile CliniTrak déjà active : le port est légitimement occupé.
    if [ "$FORCE" -eq 1 ] && [ -n "$(docker ps -q --filter 'label=com.docker.compose.project=clinitrak' 2>/dev/null)" ]; then
      warn "le port ${GATEWAY_PORT} est utilisé par l'installation CliniTrak en cours."
    else
      die "le port ${GATEWAY_PORT} est déjà utilisé. Libérez-le ou fixez GATEWAY_PORT dans deploy/.env.example avant d'installer."
    fi
  fi
  docker_root="$(docker info --format '{{.DockerRootDir}}' 2>/dev/null || true)"
  [ -n "$docker_root" ] && [ -d "$docker_root" ] && [ -r "$docker_root" ] || docker_root="$DEPLOY_DIR"
  avail_kb="$(df -Pk "$docker_root" | awk 'NR==2{print $4}')"
  if [ "${avail_kb:-0}" -lt $((MIN_DISK_GB * 1024 * 1024)) ]; then
    die "espace disque insuffisant sur ${docker_root} : $((avail_kb / 1024 / 1024)) Go disponibles, ${MIN_DISK_GB} Go requis."
  fi
fi

# --- Génération du .env ----------------------------------------------------------

log "Génération des secrets (bundle « ${BUNDLE_ARG} », mode ${MODE})..."

BATCH_CLIENT_SECRET="$(rand_alnum 48)"
EXCHANGE_CLIENT_SECRET="$(rand_alnum 48)"
# Les `$` du hash BCrypt sont doublés (`$$`) : docker compose interpole `$` dans les fichiers .env.
BATCH_CLIENT_SECRET_HASH="$(printf '%s' "$BATCH_CLIENT_SECRET" | bcrypt_hash)" || die "calcul du hash BCrypt impossible."
EXCHANGE_CLIENT_SECRET_HASH="$(printf '%s' "$EXCHANGE_CLIENT_SECRET" | bcrypt_hash)" || die "calcul du hash BCrypt impossible."
case "$BATCH_CLIENT_SECRET_HASH$EXCHANGE_CLIENT_SECRET_HASH" in
  *'$2'?'$'*) ;; *) die "hash BCrypt inattendu." ;;
esac
BATCH_CLIENT_SECRET_HASH="${BATCH_CLIENT_SECRET_HASH//\$/\$\$}"
EXCHANGE_CLIENT_SECRET_HASH="${EXCHANGE_CLIENT_SECRET_HASH//\$/\$\$}"

if [ -n "$PUBLIC_KEY" ] && [ -r "$PUBLIC_KEY" ]; then
  PUBLIC_KEY="$(grep -v -e '^-----' "$PUBLIC_KEY" | tr -d '[:space:]')"
fi
PUBLIC_KEY="$(printf '%s' "$PUBLIC_KEY" | tr -d '[:space:]')"

# Paire de clés Ed25519 des JWT : la clé privée reste dans auth-service, les autres services reçoivent la publique
command -v openssl >/dev/null 2>&1 || die "openssl est requis pour générer la paire de clés JWT."
JWT_KEY_TMP="$(mktemp)"
openssl genpkey -algorithm ed25519 -outform DER -out "$JWT_KEY_TMP" 2>/dev/null || die "génération de la clé JWT impossible."
JWT_PRIVATE_KEY="$(base64 -w0 < "$JWT_KEY_TMP")"
JWT_PUBLIC_KEY="$(openssl pkey -inform DER -in "$JWT_KEY_TMP" -pubout -outform DER 2>/dev/null | base64 -w0)"
rm -f "$JWT_KEY_TMP"
[ -n "$JWT_PRIVATE_KEY" ] && [ -n "$JWT_PUBLIC_KEY" ] || die "paire de clés JWT vide."

declare -A OVERRIDE=(
  [DB_PASSWORD]="$(rand_alnum 32)"
  [REDIS_PASSWORD]="$(rand_alnum 32)"
  [JWT_PRIVATE_KEY]="$JWT_PRIVATE_KEY"
  [JWT_PUBLIC_KEY]="$JWT_PUBLIC_KEY"
  [EXCHANGE_JWT_SECRET]="$(rand_alnum 64)"
  [PHARMACY_ENCRYPTION_KEY]="$(rand_alnum 32)"
  [BILLING_SECRET_KEY]="$(rand_alnum 32)"
  [MINIO_ACCESS_KEY]="$(rand_alnum 20)"
  [MINIO_SECRET_KEY]="$(rand_alnum 40)"
  [BATCH_CLIENT_SECRET]="$BATCH_CLIENT_SECRET"
  [BATCH_CLIENT_SECRET_HASH]="$BATCH_CLIENT_SECRET_HASH"
  [EXCHANGE_CLIENT_SECRET]="$EXCHANGE_CLIENT_SECRET"
  [EXCHANGE_CLIENT_SECRET_HASH]="$EXCHANGE_CLIENT_SECRET_HASH"
  [CLINITRAK_DEPLOYMENT_MODE]="$MODE"
  [CLINITRAK_LICENSE_PUBLIC_KEY]="$PUBLIC_KEY"
  [CLINITRAK_BUNDLE]="$BUNDLE_ARG"
)

if [ -f "$ENV_FILE" ]; then
  backup_env="${ENV_FILE}.bak-$(date +%Y%m%d-%H%M%S)"
  cp -p "$ENV_FILE" "$backup_env"
  chmod 600 "$backup_env"
  log "Ancien .env conservé dans $(basename "$backup_env")."
fi

umask 077
tmp_env="$(mktemp "${ENV_FILE}.XXXXXX")"
trap 'rm -f "$tmp_env"' EXIT
{
  declare -A written=()
  while IFS= read -r line || [ -n "$line" ]; do
    if [[ "$line" =~ ^([A-Z][A-Z0-9_]*)= ]] && [ -n "${OVERRIDE[${BASH_REMATCH[1]}]+x}" ]; then
      key="${BASH_REMATCH[1]}"
      printf '%s=%s\n' "$key" "${OVERRIDE[$key]}"
      written[$key]=1
    else
      printf '%s\n' "$line"
    fi
  done < "${DEPLOY_DIR}/.env.example"
  for key in "${!OVERRIDE[@]}"; do
    [ -n "${written[$key]+x}" ] || printf '%s=%s\n' "$key" "${OVERRIDE[$key]}"
  done
} > "$tmp_env"
chmod 600 "$tmp_env"
mv "$tmp_env" "$ENV_FILE"
trap - EXIT
log "Fichier ${ENV_FILE} créé (permissions 600). Ne le committez jamais et conservez-en une copie sûre."

if [ -n "$DRY_RUN_DIR" ]; then
  log "Mode --dry-run : aucun appel à docker, aucun démarrage."
  exit 0
fi

# --- Licence et démarrage ---------------------------------------------------------

cd "$DEPLOY_DIR"
load_install

if [ "$MODE" = "ON_PREMISE" ]; then
  [ -n "$PUBLIC_KEY" ] || warn "aucune clé publique de licence (CLINITRAK_LICENSE_PUBLIC_KEY) : renseignez-la dans deploy/.env avant d'importer une licence."
fi

if [ "$NO_START" -eq 1 ]; then
  log "--no-start : démarrage non lancé. Lancez ensuite : docker compose --env-file bundles/${BUNDLE}.env --env-file .env up -d"
  exit 0
fi

log "Téléchargement des images..."
dc pull --quiet || warn "pull incomplet : les images locales seront utilisées si elles existent."

if [ -n "$LICENSE_SRC" ]; then
  log "Import de la licence dans le volume..."
  install_license_file "$LICENSE_SRC"
elif [ "$MODE" = "ON_PREMISE" ]; then
  warn "aucune licence fournie (--license) : importez-la plus tard via POST /api/v1/license (SUPER_ADMIN)."
fi

log "Démarrage du bundle « ${BUNDLE} » (profils : ${PROFILES})..."
dc up -d

log "Attente de la santé de la passerelle (jusqu'à 5 min)..."
if wait_healthy gateway 300; then
  log "Installation terminée : passerelle disponible sur http://localhost:${GATEWAY_PORT}/actuator/health"
  log "Étape suivante : voir deploy/README.md (premier utilisateur, sauvegardes planifiées)."
else
  warn "la passerelle n'est pas saine. Consultez : docker compose --env-file bundles/${BUNDLE}.env --env-file .env logs --tail 100 gateway auth"
  exit 1
fi
