# Développement local avec données de recette

Ce guide décrit l'environnement de développement **en une commande** : toute la pile CliniTrak (PostgreSQL, Redis,
MinIO, MailHog, 11 services Java et la gateway) dans Docker, un jeu de comptes et de modules prêt pour la recette de
bout en bout, et les fichiers que lisent les tests Playwright.

> Ancien guide (services lancés à la main un par un) : [`local.md`](local.md). Production bare-metal : [`../DEPLOYMENT.md`](../DEPLOYMENT.md).
> Statut de ce guide : les scripts ont été relus et les parties sans Docker testées (génération du `.env`, seed contre une API simulée) ;
> **le démarrage réel de la pile n'a pas encore été exécuté** (voir « Limites connues » en bas).

## Prérequis

| Outil | Version | Pourquoi |
|---|---|---|
| Docker + Compose v2 | Docker 24+, Compose **2.24+** | la surcharge `docker-compose.dev.yml` utilise l'étiquette `!override` |
| Mémoire allouée à Docker | **8 Go minimum, 12 Go confortable** | 12 JVM + PostgreSQL + Redis + MinIO ; heap plafonné à 512 Mo par service (`DEV_JAVA_OPTS`) |
| `curl`, `jq`, `openssl` | courants | santé des services, seed, génération des secrets |
| Node.js | **20.19+** (ou 22.12+) | frontend Angular 20 (`scripts/dev/frontend.sh`) |
| Java 25 + Maven 3.9 | facultatif | uniquement pour lancer un service depuis l'IDE/mvn (voir plus bas) |

Espace disque : prévoir ~6 Go pour les images (chaque service est compilé par Maven dans son image).

## Démarrage en 3 commandes

```bash
scripts/dev/up.sh            # 1. pile complète + attente de santé + données de recette (1re fois : 15 à 40 min de build)
scripts/dev/frontend.sh      # 2. frontend sur http://localhost:4200 (dans un autre terminal)
scripts/dev/status.sh        # 3. contrôle : conteneurs et santé HTTP de chaque service
```

Ensuite, ouvrir http://localhost:4200 et se connecter avec l'un des comptes ci-dessous (tenant `saintluc`).

Ce que fait `up.sh` :

1. **Vérifie** Docker, Compose >= 2.24, la mémoire du démon et que les ports publiés sur l'hôte sont libres (par défaut 15432, 16379, 19000/19001, 11025, 18025, 18080 à 18091 ; voir « URLs et ports »).
2. **Crée `.env`** s'il est absent, à partir de [`.env.dev.example`](../../.env.dev.example), avec des secrets de développement
   générés (JWT en Base64, clés AES, mots de passe d'infrastructure, hash BCrypt des clients de service). `.env` est ignoré par git
   et n'est jamais committé. S'il existe déjà, il est conservé et seulement contrôlé (clés requises, JWT en Base64 valide).
   - On ne part pas de `.env.example` : celui-ci est écrit pour des services lancés depuis l'IDE (`MAIL_HOST=localhost`, secrets JWT qui ne sont pas du
     Base64 valide) et ne convient pas à la pile docker.
3. **Construit les images manquantes** (3 builds Maven à la fois, `DEV_BUILD_PARALLEL`), puis `docker compose up -d`.
4. **Attend la santé** de chacun des 12 services applicatifs (par défaut 15 minutes au plus ; `--timeout`), s'arrête dès qu'un conteneur
   plante en affichant ses dernières lignes de log.
5. **Lance `seed.sh`** (sauf `--no-seed`).

Options : `--build` (reconstruit toutes les images après un changement de code), `--infra-only`, `--no-seed`, `--timeout <s>`.

### Les scripts

| Script | Rôle |
|---|---|
| `scripts/dev/up.sh` | démarre la pile ; voir options ci-dessus |
| `scripts/dev/seed.sh` | charge modules et comptes de recette, idempotent, non interactif |
| `scripts/dev/frontend.sh` | `npm start` (proxy `/api` généré vers la gateway choisie, `GATEWAY_PORT`), `--port`, `--install` |
| `scripts/dev/status.sh` | conteneurs + sondes HTTP + présence du seed ; code 1 si un service est DOWN |
| `scripts/dev/logs.sh <service>` | journaux (`auth`, `study`, `ethics`, `ctc`, `pharmacy`, `exchange`, `billing`, `document`, `batch`, `notification`, `admin`, `gateway`, `postgres`, `redis`, `minio`, `mailhog`, `all`) ; `-n 50`, `--no-follow` |
| `scripts/dev/down.sh` | arrête la pile (données conservées) ; `--reset` supprime aussi les volumes, après confirmation (taper `oui`), ou avec `--yes` |
| `scripts/dev/host-env.sh` | affiche les variables d'environnement pour un service lancé depuis l'IDE |

## Comptes de recette

Tenant `saintluc` (créé par la migration V2 d'auth-service). E-mail = `<clé>@<slug du tenant>.clinitrak.local` (le formulaire de connexion déduit le tenant du domaine de l'e-mail).

| Clé | Rôle | E-mail |
|---|---|---|
| `super_admin` | `ROLE_SUPER_ADMIN` (amorcé au démarrage d'auth-service) | `super_admin@saintluc.clinitrak.local` |
| `admin_tenant` | `ROLE_ADMIN_TENANT` | `admin_tenant@saintluc.clinitrak.local` |
| `ctc_pm` | `ROLE_CTC_PM` | `ctc_pm@saintluc.clinitrak.local` |
| `ctc_manager` | `ROLE_CTC_MANAGER` | `ctc_manager@saintluc.clinitrak.local` |
| `ctc_coordinator` | `ROLE_CTC_COORDINATOR` | `ctc_coordinator@saintluc.clinitrak.local` |
| `ctc_cofi` | `ROLE_CTC_COFI` | `ctc_cofi@saintluc.clinitrak.local` |
| `ce_secretary` | `ROLE_CE_SECRETARY` | `ce_secretary@saintluc.clinitrak.local` |
| `ce_coordinator` | `ROLE_CE_COORDINATOR` | `ce_coordinator@saintluc.clinitrak.local` |
| `ce_member` | `ROLE_CE_MEMBER` | `ce_member@saintluc.clinitrak.local` |
| `pharmacist` | `ROLE_PHARMACIST` | `pharmacist@saintluc.clinitrak.local` |
| `investigator` | `ROLE_INVESTIGATOR` | `investigator@saintluc.clinitrak.local` |

Mots de passe (**défauts de développement, publics, à ne jamais réutiliser ailleurs**) :

- comptes de recette : `Dev@Clinitrak2026!` (variable `CLINITRAK_DEV_PASSWORD` de `.env`, ou `DEV_ACCOUNTS_PASSWORD` à l'appel du seed) ;
- `super_admin` : `Admin@Clinitrak2026!` (`CLINITRAK_BOOTSTRAP_ADMIN_PASSWORD`).

Le **compte externe** (sponsor du portail d'échange) n'est pas créé par le seed : le test s'inscrit via `/exchange/register` puis valide
l'e-mail dans MailHog (`http://localhost:18025`). `dev-accounts.json` en propose un e-mail (`sponsor@saintluc.clinitrak.local`).

Modules activés pour `saintluc` (mode SaaS) : `CTC` et ses sous-modules `CTC_PATIENTS`, `CTC_MONITORING`, `CTC_QUALITY`, `CTC_FINANCE`,
`CTC_STATISTICS`, `CTC_TRIALDESK`, puis `ETHICS`, `PHARMACY`, `BILLING`, `DOCUMENT`, `EXCHANGE` et l'option `CUSTOM_FIELDS`.
`STUDY` n'existe plus au catalogue : il est absorbé par `CTC` (le seed l'ignore s'il est demandé). Pour une autre liste :
`DEV_MODULES="CTC ETHICS" scripts/dev/seed.sh` (parents avant sous-modules).

Rappel : la liste des modules vit dans le jeton d'accès ; une désactivation n'est visible qu'au prochain login ou refresh.

### Fichiers générés pour les tests e2e

`seed.sh` écrit deux fichiers dans `scripts/dev/.generated/` (dossier ignoré par git, droits 600, contient des mots de passe de dev) :

**`dev-accounts.json`** (schéma versionné)

```jsonc
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-25T19:58:58Z",
  "urls": { "baseUrl": "http://localhost:4200", "apiUrl": "http://localhost:18080",
            "mailhogUrl": "http://localhost:18025", "mailhogApiUrl": "http://localhost:18025/api/v2",
            "minioConsoleUrl": "http://localhost:19001" },
  "tenant": { "id": "<UUID>", "slug": "saintluc", "header": "X-Tenant-ID" },
  "deploymentMode": "SAAS",                       // ou "ON_PREMISE"
  "modules": ["BILLING", "CTC", "..."],           // modules effectifs du tenant
  "commonPassword": "...",
  "accounts": {                                   // clés : super_admin, admin_tenant, ctc_pm, ctc_manager, ctc_coordinator, ctc_cofi,
    "ctc_pm": { "email": "ctc_pm@saintluc.clinitrak.local", "password": "...", "role": "ROLE_CTC_PM",
                "firstName": "Camille", "lastName": "ProjectManager", "loginVerified": true }
  },                                              //   ce_secretary, ce_coordinator, ce_member, pharmacist, investigator
  "external": { "email": "sponsor@saintluc.clinitrak.local", "password": "...", "created": false, "note": "..." }
}
```

**`dev-accounts.env`** (compatible `dotenv` et `source`) : `BASE_URL`, `API_URL`, `MAILHOG_URL`, `TENANT_SLUG`, `DEV_PASSWORD`, puis
`<CLÉ>_EMAIL` et `<CLÉ>_PASSWORD` pour chaque compte (`CTC_PM_EMAIL`, `PHARMACIST_PASSWORD`, `SUPER_ADMIN_EMAIL`...).

Les URL peuvent être remplacées à l'appel (`BASE_URL=http://staging.test API_URL=... scripts/dev/seed.sh`) : le fichier généré reflète alors ces valeurs.
Avertissement : un `down.sh --reset` supprime ces fichiers (les comptes n'existent plus) ; relancer `up.sh`.

## URLs et ports

| Quoi | URL |
|---|---|
| Frontend (ng serve) | http://localhost:4200 |
| Gateway (point d'entrée de l'API) | http://localhost:18080 (`/api/v1/...`) |
| MailHog (e-mails interceptés ; API JSON `/api/v2/messages`) | http://localhost:18025 |
| MinIO console | http://localhost:19001 (utilisateur `clinitrak_minio`, mot de passe : `MINIO_SECRET_KEY` de `.env`) |
| PostgreSQL | `localhost:15432`, utilisateur `clinitrak`, mot de passe : `DB_PASSWORD` de `.env`, bases `clinitrak_auth`, `clinitrak_study`... |
| Swagger UI | `http://localhost:<port>/swagger-ui.html` (auth : 18081 ; les autres services selon leur configuration, jeton Bearer requis pour les appels) |

### Ports publiés sur l'hôte (127.0.0.1) et collisions

Les ports **hôte** sont des variables de `.env` ; les ports **internes** du réseau docker ne changent pas (`postgres:5432`, `mailhog:1025`, gateway `8080`...).
Les défauts de développement évitent les ports usuels, pour cohabiter avec un PostgreSQL, un Redis ou un serveur déjà lancé sur la machine :

| Variable | Défaut dev | Port interne | | Variable | Défaut dev | Port interne |
|---|---|---|---|---|---|---|
| `DB_PORT` | 15432 | 5432 | | `GATEWAY_PORT` | 18080 | 8080 |
| `REDIS_PORT` | 16379 | 6379 | | `AUTH_PORT` | 18081 | 8081 |
| `MINIO_PORT` / `MINIO_CONSOLE_PORT` | 19000 / 19001 | 9000 / 9001 | | `STUDY_PORT` / `ETHICS_PORT` | 18082 / 18083 | 8082 / 8083 |
| `MAILHOG_SMTP_PORT` / `MAILHOG_UI_PORT` | 11025 / 18025 | 1025 / 8025 | | `CTC_PORT`, `PHARMACY_PORT`, `EXCHANGE_PORT`, `BILLING_PORT`, `DOCUMENT_PORT`, `BATCH_PORT`, `NOTIFICATION_PORT`, `ADMIN_PORT` | 18084 à 18091 | 8084 à 8091 |

`FRONTEND_PORT` (défaut 4200) règle `frontend.sh` ; au-delà de 4200, ajouter l'origine à `CORS_ORIGINS`. En cas de conflit, changer la valeur dans `.env`
puis relancer `up.sh` (les scripts, le seed et `dev-accounts.json` suivent). `scripts/dev/frontend.sh` génère `scripts/dev/.generated/proxy.conf.json` vers la
gateway choisie : `clinitrak-frontend/proxy.conf.json` (qui vise 8080) n'est ni utilisé ni modifié.
Sans `docker-compose.dev.yml`, `docker-compose.yml` publie les ports usuels (8080-8091, 5432...) et accepte les mêmes variables.

Les identifiants de base de données, Redis et MinIO se lisent dans `.env` ; ne pas les recopier dans un fichier versionné.

## Mode SaaS ou on-premise en développement

- **SaaS (défaut)** : `CLINITRAK_DEPLOYMENT_MODE=SAAS`. Les droits sont en base ; le seed les règle par l'API.
- **On-premise** : dans `.env`, `CLINITRAK_DEPLOYMENT_MODE=ON_PREMISE` et `CLINITRAK_LICENSE_PUBLIC_KEY=<clé publique Ed25519 du vendeur>`,
  puis `scripts/dev/up.sh` (recréer auth : `docker compose ... up -d clinitrak-auth`). Les droits viennent alors de la licence : `PUT /tenants/{id}/modules/{code}`
  répond 409, le seed le constate et n'active rien. Importer d'abord une licence signée (`POST /api/v1/license`, SUPER_ADMIN ;
  émission : `scripts/license/LicenseTool.java`), puis relancer `scripts/dev/seed.sh` pour créer les comptes. Le fichier de licence persiste dans le
  volume docker `license`. Voir [`on-premise.md`](on-premise.md) et `docs/api/modules.md`.

## Lancer un service seul depuis mvn ou l'IDE

```bash
scripts/dev/up.sh --infra-only          # postgres, redis, minio, mailhog uniquement
eval "$(scripts/dev/host-env.sh)"       # DB_HOST=localhost, mots de passe, JWT_SECRET... lus dans .env
cd auth-service && mvn spring-boot:run -Dspring-boot.run.profiles=dev
```

- `host-env.sh` n'écrit rien : il affiche des `export` pour votre shell. Dans l'IDE, copier ces variables dans la configuration d'exécution.
- Le SUPER_ADMIN est amorcé par auth-service au premier démarrage sur une base vide (variables `CLINITRAK_BOOTSTRAP_*` incluses dans `host-env.sh`).
- Ports par défaut des `application.yml` : auth 8081, study 8082, **ethics 8093** (lancer avec `SERVER_PORT=8083` pour s'aligner sur la pile docker),
  ctc 8084, pharmacy 8085, exchange 8086, billing 8087, document 8088, batch 8089, notification 8090, admin 8091.
- La gateway lancée sur l'hôte résout ses cibles par `<SERVICE>_SERVICE_HOST` (défaut : noms de conteneurs). Pour viser `localhost` :
  `AUTH_SERVICE_HOST=localhost STUDY_SERVICE_HOST=localhost STUDY_SERVICE_PORT=8082 ETHICS_SERVICE_HOST=localhost ETHICS_SERVICE_PORT=8083 CTC_SERVICE_HOST=localhost PHARMACY_SERVICE_HOST=localhost EXCHANGE_SERVICE_HOST=localhost DOCUMENT_SERVICE_HOST=localhost BILLING_SERVICE_HOST=localhost NOTIFICATION_SERVICE_HOST=localhost BATCH_SERVICE_HOST=localhost ADMIN_SERVICE_HOST=localhost`.
- Jeton de service d'un service local (batch, exchange) : `SERVICE_CLIENT_SECRET` = `BATCH_CLIENT_SECRET` / `EXCHANGE_CLIENT_SECRET` de `.env`, et `AUTH_SERVICE_URL=http://localhost:8081` (service auth lancé sur l'hôte)
  (auth-service doit connaître le hash correspondant : `host-env.sh` ne le porte pas, c'est la configuration de la pile docker).
- Reconstruire et relancer un seul service de la pile après une modification :
  `docker compose -p clinitrak-dev -f docker-compose.yml -f docker-compose.dev.yml --env-file .env up -d --build clinitrak-ctc`.

## Dépannage

| Symptôme | Cause probable et remède |
|---|---|
| `Ports déjà utilisés ...` | un PostgreSQL/Redis local ou un autre service occupe le port. `ss -ltnp \| grep :15432`. Changer la variable correspondante dans `.env` (`DB_PORT`, `GATEWAY_PORT`, `MAILHOG_SMTP_PORT`...). Rien à arrêter : tous les ports hôte se changent dans `.env` (voir « Ports publiés »). |
| `docker compose` : « additional properties ... `!override` » | Compose trop ancien. Mettre à jour (>= 2.24). |
| Conteneurs tués (`Exited (137)`), machine qui swappe | mémoire insuffisante. Allouer 8 à 12 Go à Docker, fermer l'IDE le temps du démarrage, ou `--infra-only` et ne lancer que les services utiles depuis l'IDE. Ajuster `DEV_JAVA_OPTS` (`-Xmx`) dans `.env`. |
| Build très long ou « no space left on device » | chaque image compile le module Maven concerné (`deploy/Dockerfile`). `docker system df`, `docker builder prune`. Réduire `DEV_BUILD_PARALLEL` si le build sature la RAM. |
| Un service est `exited` avec une erreur Liquibase (`Validation Failed`, `checksum`, `relation ... already exists`) | la base contient une ancienne version d'une migration modifiée depuis (le journal des changements signale des migrations réécrites, par exemple les champs configurables). Remède de développement : `scripts/dev/down.sh --reset` puis `up.sh`. Ne jamais corriger une migration déjà appliquée ailleurs. Journaux : `scripts/dev/logs.sh <service> -n 200 --no-follow`. |
| `password authentication failed for user "clinitrak"` | le volume PostgreSQL a été créé avec un autre `DB_PASSWORD` (ancien `.env` supprimé ou régénéré). `down.sh --reset`, ou remettre l'ancien `.env`. |
| `seed.sh` : connexion du SUPER_ADMIN refusée (401) | le SUPER_ADMIN est amorcé une seule fois, au premier démarrage d'auth-service, et seulement s'il n'en existe aucun. Si `.env` a changé depuis : `down.sh --reset`, ou `DEV_ADMIN_EMAIL=... DEV_ADMIN_PASSWORD=... scripts/dev/seed.sh`. |
| `seed.sh` : compte « existe déjà » mais connexion refusée | compte créé plus tôt avec un autre mot de passe. `down.sh --reset`, ou `DEV_ACCOUNTS_PASSWORD=<ancien mot de passe>`. Cinq échecs verrouillent un compte 30 minutes. |
| Erreurs 403 `module-not-licensed` dans l'interface | le jeton date d'avant l'activation du module : se reconnecter. Vérifier `scripts/dev/seed.sh` (modules effectifs dans le récapitulatif). |
| Erreurs 502/504 de la gateway | un service aval est arrêté : `scripts/dev/status.sh`. |
| E-mails absents dans MailHog | contrôler `MAIL_HOST=mailhog` dans `.env` (et non `localhost`) pour la pile docker. |
| Réinitialiser complètement | `scripts/dev/down.sh --reset` (confirmation) puis `scripts/dev/up.sh`. Les images sont conservées ; `docker image rm` pour les supprimer. |

## Tests Playwright (e2e)

Les tests de bout en bout sont dans `e2e/` et décrits par leur propre guide : voir [`e2e/README.md`](../../e2e/README.md) (rédigé séparément ; ce guide
n'en reprend pas le contenu). Ordre habituel : `scripts/dev/up.sh` (qui exécute le seed), `scripts/dev/frontend.sh`, puis les commandes de `e2e/README.md`.
Les comptes, mots de passe et URL de la recette sont dans `scripts/dev/.generated/dev-accounts.json` (schéma ci-dessus).

## Sécurité du poste de développement

- Tous les ports publiés sont liés à `127.0.0.1`. Les mots de passe par défaut (`Dev@Clinitrak2026!`, `Admin@Clinitrak2026!`) sont publics : ne pas
  exposer cette pile sur un réseau partagé, ne pas la déployer.
- `.env` et `scripts/dev/.generated/` sont ignorés par git (`.gitignore`, `scripts/dev/.gitignore`). Ne jamais committer `.env` ni `.env.prod`.

## Ce qui a été corrigé dans `docker-compose.yml`

`docker compose up` fonctionne désormais sans la surcharge pour tout ce qui était un vrai défaut ; `docker-compose.dev.yml` ne garde que le propre au
développement (ports liés à `127.0.0.1`, heap JVM plafonné, limite de débit d'auth relevée, journaux réduits) :

1. **Builds** : tous les services se construisent avec `deploy/Dockerfile` (contexte = racine, `--build-arg SERVICE=...`) ; les Dockerfiles par service faisaient `COPY ../pom.xml` hors contexte.
   Ils restent dans le dépôt, de même que la matrice de `.github/workflows/docker-build.yml`, qui les utilise encore (non corrigée ici).
2. **Healthchecks** en `wget` (l'image alpine n'a pas `curl`) pour auth, study, ethics et tous les autres ; MinIO : `mc ready` avec repli sur la sonde HTTP.
3. **Gateway** : `REDIS_PASSWORD`, `STUDY_SERVICE_PORT=8082`, `ETHICS_SERVICE_PORT=8083`, `BILLING_SERVICE_HOST`. Les défauts de `application.yml` (8092/8093) restent ceux de la production bare-metal.
4. **auth** : amorçage du SUPER_ADMIN (`CLINITRAK_BOOTSTRAP_*`), mode de déploiement et clé de licence (aucune clé requise en SaaS), volume `license`, URL de notification-service, clients de service batch et exchange.
5. **exchange, batch, admin** : `AUTH_SERVICE_URL` et URL des autres services vers les noms de conteneurs ; `SERVICE_CLIENT_SECRET` pour exchange et batch.
6. **billing** : port 8087 publié ; **ctc** : `BILLING_SERVICE_URL`.
7. **Redis** : `--requirepass` n'est ajouté que si `REDIS_PASSWORD` est renseigné.
8. **Secrets** : `JWT_SECRET` et `EXCHANGE_JWT_SECRET` ont partout un défaut en Base64 valide (les services les décodent en Base64) ; `.env.example` aussi, avec `MAIL_HOST=mailhog` ; mots de passe de base et noms d'utilisateur alignés (`DB_USER`, `DB_PASSWORD`).
9. **Document-service** attend que MinIO soit sain (il crée le bucket `clinitrak-documents` au démarrage et ne réessaie pas).

Reste hors de portée de la configuration : exchange-service n'envoie pas encore l'e-mail de vérification des comptes externes (`ExternalUserService` : `TODO`
côté code). Tant que ce n'est pas branché, un compte du portail ne peut pas être vérifié ; le scénario « inscription du sponsor puis vérification dans MailHog »
de la recette n'est donc pas réalisable par l'interface.

## Limites connues

- Aucune des commandes Docker n'a été exécutée lors de la rédaction (pas de Docker sur la machine d'écriture) : build des images, `docker compose up`,
  healthchecks, amorçage du SUPER_ADMIN, configuration des clients de service et route de la gateway n'ont été vérifiés que par lecture du code.
  Le premier lancement réel peut révéler des ajustements (temps de démarrage, variables manquantes d'un service).
- Le seed a été exécuté seulement contre une API simulée (même contrat que `AuthController`, `ModuleController`, `TenantController`).
- Le calcul du hash BCrypt exige `htpasswd`, `python3-bcrypt` ou Docker (conteneur `httpd:2.4-alpine` jetable, téléchargé au premier besoin).
- Le seed ne crée pas de données métier (études, dossiers, médicaments) : la recette les crée par l'interface (voir `docs/RECETTE-FLUX.md`).
