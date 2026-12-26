#!/usr/bin/env bash
# ============================================================
# CliniTrak — fonctions communes des scripts d'installation et d'exploitation
# (install.sh, backup.sh, restore.sh, upgrade.sh, support-bundle.sh). À sourcer, pas à exécuter.
# Aucune fonction n'écrit de secret dans la sortie.
# ============================================================

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HELPER_IMAGE="${CLINITRAK_HELPER_IMAGE:-postgres:16-alpine}"   # déjà tirée par le socle ; fournit sh, tar, cp
LICENSE_FILE_NAME="clinitrak.license"
SECRET_NAME_REGEX='SECRET|PASSWORD|KEY|HASH|TOKEN'

log()  { printf '[clinitrak] %s\n' "$*" >&2; }
warn() { printf '[clinitrak] ATTENTION : %s\n' "$*" >&2; }
die()  { printf '[clinitrak] ERREUR : %s\n' "$*" >&2; exit 1; }

# --- Environnement ------------------------------------------------------------

# Lit la valeur d'une variable dans un fichier .env sans l'évaluer (les `$$` des hash restent tels quels).
# usage : env_get <fichier> <NOM> [défaut]
env_get() {
  local file="$1" key="$2" default="${3:-}" line
  if [ -f "$file" ]; then
    line="$(grep -E "^${key}=" "$file" | tail -n 1 || true)"
    if [ -n "$line" ]; then
      line="${line#*=}"
      line="${line%%[[:space:]]#*}"      # commentaire en fin de ligne
      printf '%s' "${line%"${line##*[![:space:]]}"}"
      return 0
    fi
  fi
  printf '%s' "$default"
}

# Remplace (ou ajoute) NOM=valeur dans un fichier .env en conservant ses permissions.
# usage : env_set <fichier> <NOM> <valeur>
env_set() {
  local file="$1" key="$2" value="$3" tmp
  tmp="$(mktemp "${file}.XXXXXX")"
  awk -v k="$key" -v v="$value" 'BEGIN{done=0}
    $0 ~ "^"k"=" { if(!done){print k"="v; done=1}; next }
    { print }
    END{ if(!done) print k"="v }' "$file" > "$tmp"
  chmod --reference="$file" "$tmp" 2>/dev/null || chmod 600 "$tmp"
  mv "$tmp" "$file"
}

# Vérifie que docker et le plugin compose sont présents.
require_docker() {
  command -v docker >/dev/null 2>&1 || die "docker est introuvable. Installez Docker Engine (https://docs.docker.com/engine/install/)."
  docker compose version >/dev/null 2>&1 || die "le plugin « docker compose » (v2) est introuvable."
  docker info >/dev/null 2>&1 || die "le démon Docker ne répond pas (service arrêté ou droits insuffisants : groupe « docker » ?)."
}

# Positionne BUNDLE à partir de .env et se place dans deploy/. À appeler après require_docker.
load_install() {
  cd "$DEPLOY_DIR"
  [ -f .env ] || die "deploy/.env introuvable : lancez d'abord ./install.sh."
  BUNDLE="$(env_get .env CLINITRAK_BUNDLE)"
  [ -n "$BUNDLE" ] || die "CLINITRAK_BUNDLE absent de deploy/.env (installation non faite avec install.sh ?)."
  [ -f "bundles/${BUNDLE}.env" ] || die "bundle inconnu : ${BUNDLE}."
  DB_USER="$(env_get .env DB_USER clinitrak)"
  REGISTRY="$(env_get .env CLINITRAK_REGISTRY clinitrak)"
  PROFILES="$(env_get "bundles/${BUNDLE}.env" COMPOSE_PROFILES)"
}

# docker compose avec les fichiers d'environnement du bundle installé.
dc() { docker compose --env-file "bundles/${BUNDLE}.env" --env-file .env "$@"; }

# Nom réel d'un volume du projet compose (clinitrak_license, ...), via ses libellés.
# usage : volume_name <licence|postgres_data|minio_data|...>
volume_name() {
  local short="$1" name
  name="$(docker volume ls -q --filter "label=com.docker.compose.project=clinitrak" \
          --filter "label=com.docker.compose.volume=${short}" | head -n 1 || true)"
  printf '%s' "${name:-clinitrak_${short}}"
}

profile_active() { case ",${PROFILES}," in *",$1,"*) return 0 ;; *) return 1 ;; esac; }

# Attend qu'un conteneur de service soit « healthy ». usage : wait_healthy <service> [secondes]
wait_healthy() {
  local svc="$1" timeout="${2:-300}" waited=0 cid status
  while [ "$waited" -lt "$timeout" ]; do
    cid="$(dc ps -q "$svc" 2>/dev/null | head -n 1 || true)"
    if [ -n "$cid" ]; then
      status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || echo inconnu)"
      case "$status" in
        healthy|running) return 0 ;;
        exited|dead) return 1 ;;
      esac
    fi
    sleep 5; waited=$((waited + 5))
  done
  return 1
}

# Attend que tous les services démarrés soient sains. Affiche ceux qui ne le sont pas.
wait_all_healthy() {
  local timeout="${1:-300}" svc bad=0
  for svc in $(dc ps --services 2>/dev/null); do
    if ! wait_healthy "$svc" "$timeout"; then warn "service non sain : ${svc}"; bad=1; fi
  done
  return "$bad"
}

# Copie un fichier de licence dans le volume `license`, avec les droits de l'utilisateur de l'image auth
# (le service doit pouvoir le remplacer lors d'un import via POST /api/v1/license).
# usage : install_license_file <fichier>
install_license_file() {
  local src="$1"
  [ -r "$src" ] || die "licence illisible : ${src}"
  dc run --rm -T --no-deps --entrypoint sh auth \
    -c "umask 077 && cat > /app/license/${LICENSE_FILE_NAME}" < "$src" >/dev/null \
    || die "copie de la licence dans le volume impossible."
}

# Exécute une commande dans un conteneur utilitaire avec les volumes donnés. usage : helper_run <args docker run...>
helper_run() { docker run --rm "$@"; }

# --- Masquage (support-bundle) ------------------------------------------------

# Filtre stdin -> stdout : masque la valeur de toute ligne NOM=valeur / NOM: valeur (YAML, .env)
# dont le nom contient SECRET, PASSWORD, KEY, HASH ou TOKEN (insensible à la casse).
mask_config() {
  sed -E "s/^([[:space:]]*(-[[:space:]]+)?[\"']?[A-Za-z0-9_.-]*(${SECRET_NAME_REGEX})[A-Za-z0-9_.-]*[\"']?[[:space:]]*[:=]).*/\1 ***MASQUE***/I"
}

# Filtre stdin -> stdout pour les journaux : jetons JWT, Bearer, paires secret=valeur et adresses e-mail.
scrub_logs() {
  sed -E \
    -e 's/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/***JWT***/g' \
    -e 's/([Bb]earer )[A-Za-z0-9._~+\/=-]+/\1***MASQUE***/g' \
    -e "s/([A-Za-z0-9_.-]*(${SECRET_NAME_REGEX})[A-Za-z0-9_.-]*[\"']?[[:space:]]*[:=][[:space:]]*[\"']?)[^[:space:],;&\"']+/\1***MASQUE***/Ig" \
    -e 's/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/***EMAIL***/g'
}
