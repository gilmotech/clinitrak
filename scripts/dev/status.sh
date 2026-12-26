#!/usr/bin/env bash
# =============================================================================
# status.sh — état de la pile de développement : conteneurs, santé HTTP de chaque service, frontend, seed
#
# Usage : scripts/dev/status.sh        (code de sortie 1 si un service applicatif ne répond pas)
# =============================================================================
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

cd "${ROOT_DIR}"
down_count=0

printf '%sConteneurs%s\n' "${C_BOLD}" "${C_NC}"
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  compose ps --format 'table {{.Name}}\t{{.Status}}' 2>/dev/null || log_warn "docker compose ps indisponible"
else
  log_warn "Docker absent ou arrêté : seules les sondes HTTP ci-dessous sont possibles."
fi

printf '\n%sSanté HTTP (ports publiés sur 127.0.0.1)%s\n' "${C_BOLD}" "${C_NC}"
printf '  %-24s %-6s %s\n' "SERVICE" "PORT" "ÉTAT"
for entry in "${SERVICES_TABLE[@]}"; do
  svc="${entry%%|*}"; rest="${entry#*|}"; port="${rest%%|*}"; path="${rest#*|}"
  if http_up "http://127.0.0.1:${port}${path}"; then
    printf '  %-24s %-6s %sUP%s\n' "${svc}" "${port}" "${C_GREEN}" "${C_NC}"
  else
    printf '  %-24s %-6s %sDOWN%s\n' "${svc}" "${port}" "${C_RED}" "${C_NC}"
    down_count=$((down_count + 1))
  fi
done
if http_up "http://127.0.0.1:$(dev_port MAILHOG_UI_PORT)/"; then
  printf '  %-24s %-6s %sUP%s\n' "mailhog" "$(dev_port MAILHOG_UI_PORT)" "${C_GREEN}" "${C_NC}"
else
  printf '  %-24s %-6s %sDOWN%s\n' "mailhog" "$(dev_port MAILHOG_UI_PORT)" "${C_RED}" "${C_NC}"
fi
if http_up "http://127.0.0.1:$(dev_port FRONTEND_PORT)/"; then
  printf '  %-24s %-6s %sUP%s\n' "frontend (ng serve)" "$(dev_port FRONTEND_PORT)" "${C_GREEN}" "${C_NC}"
else
  printf '  %-24s %-6s %s%s\n' "frontend (ng serve)" "$(dev_port FRONTEND_PORT)" "arrêté (scripts/dev/frontend.sh)" ""
fi

printf '\n%sDonnées de recette%s\n' "${C_BOLD}" "${C_NC}"
if [ -f "${GENERATED_DIR}/dev-accounts.json" ]; then
  log_info "scripts/dev/.generated/dev-accounts.json présent (généré le $(jq -r '.generatedAt // "?"' "${GENERATED_DIR}/dev-accounts.json" 2>/dev/null || echo '?'))"
else
  log_info "pas encore chargées : scripts/dev/seed.sh"
fi

[ "${down_count}" -eq 0 ] || { echo ""; log_warn "${down_count} service(s) applicatif(s) ne répondent pas : scripts/dev/logs.sh <service>"; exit 1; }
