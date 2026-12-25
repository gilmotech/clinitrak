#!/usr/bin/env bash
# =============================================================================
# host-env.sh — affiche les variables d'environnement pour lancer UN service depuis l'IDE ou mvn
#               contre l'infrastructure docker (scripts/dev/up.sh --infra-only)
#
# Usage :
#   eval "$(scripts/dev/host-env.sh)"
#   cd auth-service && mvn spring-boot:run -Dspring-boot.run.profiles=dev
#
# Les valeurs viennent de .env (jamais écrites ailleurs). Les services de la pile docker joignent l'infrastructure par
# le réseau docker ; un service lancé sur l'hôte la joint par localhost, d'où DB_HOST/REDIS_HOST/MAIL_HOST ci-dessous.
# Les ports applicatifs ne sont PAS fixés ici (SERVER_PORT est propre à chaque service) : voir dev-local.md.
# =============================================================================
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

[ -f "${ENV_FILE}" ] || die ".env absent : lancer d'abord scripts/dev/up.sh --infra-only"

emit() { printf 'export %s=%q\n' "$1" "$2"; }

emit DB_HOST localhost
emit DB_PORT "$(dev_port DB_PORT)"
emit DB_USER "$(env_get DB_USER clinitrak)"
emit DB_USERNAME "$(env_get DB_USER clinitrak)"
emit DB_PASSWORD "$(env_get DB_PASSWORD)"
emit REDIS_HOST localhost
emit REDIS_PORT "$(dev_port REDIS_PORT)"
emit REDIS_PASSWORD "$(env_get REDIS_PASSWORD)"
emit JWT_SECRET "$(env_get JWT_SECRET)"
emit EXCHANGE_JWT_SECRET "$(env_get EXCHANGE_JWT_SECRET)"
emit PHARMACY_ENCRYPTION_KEY "$(env_get PHARMACY_ENCRYPTION_KEY)"
emit BILLING_SECRET_KEY "$(env_get BILLING_SECRET_KEY)"
emit MAIL_HOST localhost
emit MAIL_PORT "$(dev_port MAILHOG_SMTP_PORT)"
emit SMTP_HOST localhost
emit SMTP_PORT "$(dev_port MAILHOG_SMTP_PORT)"
emit MINIO_ENDPOINT "http://localhost:$(dev_port MINIO_PORT)"
emit MINIO_ACCESS_KEY "$(env_get MINIO_ACCESS_KEY clinitrak_minio)"
emit MINIO_SECRET_KEY "$(env_get MINIO_SECRET_KEY)"
emit CLINITRAK_ROOT_DOMAIN localhost
emit CLINITRAK_DEPLOYMENT_MODE "$(env_get CLINITRAK_DEPLOYMENT_MODE SAAS)"
emit CLINITRAK_BOOTSTRAP_ADMIN_EMAIL "$(env_get CLINITRAK_BOOTSTRAP_ADMIN_EMAIL)"
emit CLINITRAK_BOOTSTRAP_ADMIN_PASSWORD "$(env_get CLINITRAK_BOOTSTRAP_ADMIN_PASSWORD)"
emit CLINITRAK_BOOTSTRAP_TENANT_SLUG "$(env_get CLINITRAK_BOOTSTRAP_TENANT_SLUG saintluc)"
emit CLINITRAK_RATE_LIMIT_MAX "$(env_get CLINITRAK_RATE_LIMIT_MAX 1000)"
# Les URL entre services et les noms de bases (clinitrak_study, ...) gardent les défauts des application.yml (localhost).
