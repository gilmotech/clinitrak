# Chantier 6 — Vente en SaaS et en installation locale (licence + packaging)

Objectif : vendre chaque module (et sous-module) **en SaaS** sur votre plateforme multi-tenant **et** en
**installation sur l'infrastructure de l'hôpital**, avec le même code et la même logique de droits.

État de départ (chantiers 1 à 3) : droits par tenant dans auth-service (`modules`, `tenant_modules`), claim JWT
`modules`, contrôle au gateway, Éthique et Pharmacie utilisables sans CTC. Rien n'est prévu pour le packaging
chez le client, et les droits sont modifiables par un SUPER_ADMIN de l'établissement.

> **Décisions retenues (2026-12-24)** : licence annuelle renouvelable (30 j de grâce puis 60 j de lecture seule),
> modules seulement (pas de limites appliquées en v1), fonctionnement hors ligne. **Étapes 6.1 à 6.3 réalisées** (voir `docs/api/modules.md`).

## 1. Principe : un seul modèle de droits, deux sources

Le reste de la plateforme ne connaît que la claim `modules`. Seule **l'origine** des droits change :

| Mode | Source des droits | Qui peut les modifier |
|---|---|---|
| SaaS | `tenant_modules` (base d'auth-service) | Vous (SUPER_ADMIN de la plateforme) |
| Installation locale | **Fichier de licence signé** lu par auth-service | Personne chez le client : seul un nouveau fichier signé par vous |

Auth-service expose une interface `EntitlementSource` avec deux implémentations (`DatabaseEntitlementSource`,
`LicenseFileEntitlementSource`), choisie par la propriété `clinitrak.deployment.mode` = `SAAS` | `ON_PREMISE`.
`ModuleEntitlementService`, la claim JWT et le gateway restent inchangés.

## 2. Licence signée (installation locale)

**Format** : JSON signé (JWS, ES256 ou EdDSA ; jjwt est déjà là), clé publique embarquée dans l'image, clé privée
chez vous uniquement.

```json
{ "licenseId": "…", "customer": "Hôpital X", "tenantSlug": "hopital-x",
  "issuedAt": "2026-…", "validFrom": "…", "validUntil": "…",
  "modules": [ { "code": "ETHICS", "validUntil": "…", "options": {…} }, { "code": "CTC" }, { "code": "CTC_QUALITY" } ],
  "limits": { "maxUsers": 50 }, "hardwareHint": null }
```

**Règles**
- Les règles actuelles s'appliquent telles quelles : sous-module exige son parent, dates incluses, module retiré de la vente.
- Vérification au démarrage et toutes les 24 h ; clé publique seule, aucune connexion vers vous obligatoire (hôpitaux isolés).
- **Période de grâce** après expiration (ex. 30 jours, alertes aux admins), puis passage en lecture seule puis refus.
- `POST/PUT /api/v1/tenants/{id}/modules` renvoie **409** en mode `ON_PREMISE` (modifier = importer une nouvelle licence :
  `POST /api/v1/license`, SUPER_ADMIN local, remplace le fichier après vérification de la signature).
- Limites (`maxUsers`, etc.) appliquées par auth-service (création d'utilisateur).
- Journal d'audit des imports et expirations ; révocation par expiration courte + renouvellement (pas de CRL en v1).
- Un seul tenant par licence locale ; le tenant est créé au premier démarrage à partir de la licence.

**Outil côté vendeur** : une commande (module Maven ou script) `license-tool issue --customer … --modules …` qui signe,
et un registre des licences émises (qui, quoi, jusqu'à quand). Hors dépôt public : la clé privée n'est jamais committée.

## 3. Bundles et dépendances

Chaque bundle = **socle + modules**. Le socle minimal est obligatoire, les services transverses dépendent des modules choisis.

| Composant | Rôle | Nécessaire pour |
|---|---|---|
| PostgreSQL | une base par service | tous |
| auth-service | connexion, JWT, droits, licence | tous (socle) |
| gateway (+ Redis) | routage, contrôle des modules, limitation de débit | tous (socle) ; Redis pour le rate limiting |
| admin-service | administration, journal d'audit | socle |
| notification-service (+ SMTP) | e-mails | socle ; requis par Éthique, Pharmacie, Exchange |
| batch-service | rappels planifiés | socle optionnel (à rendre tenant-aware, voir §7) |
| MinIO | stockage de fichiers | `DOCUMENT` ; auth-service le référence aussi |
| study-service + ctc-service | cœur CTC et sous-modules | `CTC*` |
| ethics-service | Comité d'Éthique | `ETHICS` (sans CTC : référentiel local) |
| pharmacy-service | Pharmacie | `PHARMACY` (sans CTC : référentiel local) |
| exchange-service | portail externe | `EXCHANGE` |
| document-service | GED | `DOCUMENT` |
| billing-service | facturation | `BILLING` |

Livrable : une **matrice de dépendances** vérifiée par test (démarrer « socle + Éthique » seul et dérouler un scénario),
sans appel inter-service vers un module absent. Les points déjà traités : Éthique et Pharmacie sans study-service.
À traiter : batch, exchange (voir §7).

## 4. Packaging

- **Images** : une image par service (Dockerfiles existants), versionnées et signées, publiées dans un registre ;
  pour le client hors ligne, archive `docker save` + checksums.
- **Orchestration locale** : `docker compose` avec **profils** par module (`--profile ethics --profile pharmacy`) et fichiers
  `bundles/<nom>.env` ; option Helm pour les hôpitaux sous Kubernetes (v2).
- **Installateur** : script `install.sh` (vérifie Docker, ports, espace disque ; génère les secrets : clé JWT, mots de passe base,
  clé de chiffrement pharmacie ; importe la licence ; crée le tenant et le premier SUPER_ADMIN local).
- **Mises à jour** : migrations Liquibase automatiques au démarrage, sauvegarde préalable, `upgrade.sh` avec retour arrière
  (image précédente + dump), notes de version, compatibilité n-1 de la claim JWT.
- **Sauvegardes et restauration** : scripts `backup.sh` / `restore.sh` (PostgreSQL + MinIO), procédure documentée.
- **Observabilité** : `/actuator/health`, journaux dans un volume, `support-bundle.sh` (journaux nettoyés, sans données patients).
- Les scripts actuels (`scripts/deploy.sh`, systemd, nginx) restent pour votre serveur SaaS ; ils ne sont pas réutilisés tels quels.

## 5. Frontend

Une seule application Angular, **configuration d'exécution** (`/assets/runtime-config.json` ou `/api/v1/modules/me`) qui
masque routes et menus des modules absents (chantier 4). Deux niveaux :
1. v1 : même build pour tous, modules masqués par la claim (le code des autres modules est livré mais inaccessible).
2. v2 : builds par bundle (imports lazy conditionnels) pour réduire la surface livrée. À décider selon l'exigence des clients.

## 6. Sécurité et conformité

- Secrets : générés à l'installation, jamais dans l'image ni dans git ; rotation documentée.
- TLS : reverse proxy fourni (nginx/Traefik) avec certificats du client ; communication inter-services dans un réseau Docker interne.
- Données de santé : aucune télémétrie par défaut ; envoi de métriques anonymes désactivé et opt-in.
- Anti-contournement (réaliste) : la licence signée empêche l'auto-activation ; un client qui modifie le code ou l'image relève du contrat, pas de la technique.
- RGPD : en installation locale l'hôpital est responsable de traitement ; contrat de maintenance, accord de sous-traitance pour le support.
- Revue de sécurité (dépendances, images) avant chaque version livrée.

## 7. Pré-requis techniques (audit du 2026-12-24)

| # | Pré-requis | Résultat de l'audit | État |
|---|---|---|---|
| 1 ✅ | exchange-service sans claim `modules` | Son JWT (distinct, ADR-002) n'a que `tenantId`, `userId`, `roles`. Imposer le module demande de connaître les droits du tenant : appel à auth-service (nécessite une **authentification de service à service, inexistante**) ou claim ajoutée à l'émission. En installation locale, le service n'est simplement pas déployé sans module EXCHANGE (route absente). En SaaS, la règle reste `enforced: false` | **Fait** : `ExchangeModuleFilter` (voir `docs/api/modules.md`) |
| 2 ✅ | batch-service | Les 3 jobs sont des **maquettes** : destinataires codés en dur ou UUID aléatoire, aucun tenant, appel Feign sans JWT vers une route inexistante (`/pharmacy/medications/alerts`, la vraie est `/pharmacy/alerts` et renvoie un objet, avec JWT et tenant exigés). Un déploiement local enverrait de faux e-mails. Fait : les jobs planifiés sont **désactivés par défaut** (`BATCH_JOB_NIGHTLY_REMINDER`, `BATCH_JOB_WEEKLY_REPORT`, `BATCH_JOB_MONTHLY_BILLING`), à n'activer que pour les modules livrés. Le rapport hebdomadaire est désormais réel : par tenant PHARMACY, jeton de service, vrais destinataires. Nocturne et mensuel restent des maquettes désactivées | **Fait** (hebdo), maquettes en attente |
| 3 | auth-service ↔ MinIO | Aucune dépendance : seul le texte du catalogue cite MinIO. Seul document-service l'utilise | **Sans objet** |
| 4 ✅ | Clé JWT partagée (HMAC) | Chaque service possède son propre `JwtService` HMAC + le gateway : passer en asymétrique (auth signe, les autres vérifient avec la clé publique) touche 8 services et leurs tests. Non fait ici : à traiter en une passe dédiée, avec rotation de clé | **Fait** : EdDSA, voir `docs/api/modules.md` |
| 5 | notification optionnelle | Aucun service n'appelle réellement notification-service (rappels éthique/pharmacie = journaux ou `TODO`, e-mail de vérification d'exchange délégué sans client). Il n'est donc pas requis pour un bundle minimal | **Sans objet aujourd'hui** |
| 6 ✅ | Un tenant fixe en local | La licence crée et lie le tenant (6.2). Reste à ne plus exiger `X-Tenant-ID` côté utilisateur en mode `ON_PREMISE` (résolution par défaut sur le tenant de la licence) | **Fait** (auth-service ; voir `docs/api/auth-service.md`) |
| 7 ✅ | Invitation d'utilisateurs (admin-service) | Toujours simulée (journalisée). Une vraie invitation demande un flux : jeton d'invitation, e-mail, définition du mot de passe, rôle | **Fait** (lien à usage unique, voir `docs/api/modules.md`) |
| 8 | Données de démonstration, licence d'essai | `scripts/demo-data.sh` existe ; licence d'essai = `LicenseTool issue` sur 30 jours | **Outillé** |

**Décision prise : JWT de service (réalisé pour auth-service, batch, pharmacie et notification).** Elle débloque batch par tenant (2), exchange (1) et
l'invitation (7). Options : (a) JWT de service signé par auth-service (client credentials, durée courte), recommandé ;
(b) secret partagé `X-Internal-Token` dans un réseau interne (simple, moins sûr) ; (c) mTLS (le plus robuste, lourd à
installer chez un hôpital).

## 8. Découpage en étapes

| Étape | Contenu | Dépend de | Taille |
|---|---|---|---|
| 6.1 ✅ | `EntitlementSource`, mode `SAAS` / `ON_PREMISE`, 409 sur la modification en local | chantier 1 | S |
| 6.2 ✅ | Licence : format JWS, vérification, import `POST /api/v1/license`, grâce, limites, audit, tests | 6.1 | M |
| 6.3 ✅ | `license-tool` (émission) + registre + procédure de gestion des clés | 6.2 | S |
| 6.4 | Pré-requis §7 : audit fait, jobs batch neutralisés par défaut ; reste authentification de service, clé asymétrique, tenant fixe, invitation | — | M |
| 6.5 ✅ | Profils compose par module, `bundles/*.env`, scénario de test « socle + Éthique seul » en CI | 6.4, chantier 3 | M |
| 6.6 | Installateur, `upgrade.sh`, `backup.sh` / `restore.sh`, `support-bundle.sh` | 6.5 | M |
| 6.7 | Frontend piloté par les modules et configuration d'exécution (avec le chantier 4) | chantier 4 | M |
| 6.8 | Documentation (installation, exploitation, sécurité), contrat de licence type, pilote chez un hôpital | tout | M |

## 9. Décisions à prendre

1. Modèle de licence : durée annuelle avec renouvellement, ou perpétuelle + maintenance ? (impacte la grâce et l'expiration)
2. Limites commerciales à appliquer (utilisateurs, études, stockage) ou seulement les modules ?
3. Hôpitaux hors ligne obligatoires (aucune connexion sortante) ou connexion de licence autorisée ?
4. Orchestration visée : Docker Compose seul, ou Kubernetes aussi ?
5. Frontend : build unique (v1) suffisant ?
6. Qui assure les mises à jour et le support chez le client : vous ou leur équipe IT ?
7. Un hôpital en installation locale peut-il aussi utiliser vos services SaaS (mode hybride) ?

## 10. État de la 6.5 (bundles docker compose)

Livré dans `deploy/` : `docker-compose.yml` (socle toujours démarré ; modules par profils `ctc`, `ethics`, `pharmacy`,
`exchange`, `document`, `batch`), `bundles/{ethics,pharmacy,ctc,full}.env`, `.env.example`, `Dockerfile` unique à contexte
racine (`--build-arg SERVICE=…`), `check-bundles.py` (vérifie sans Docker les dépendances par bundle, les ports publiés,
l'absence de secrets par défaut).

Constats : (1) les Dockerfiles par service existants ne peuvent pas se construire (`COPY ../pom.xml` hors contexte) ;
(2) le compose de développement mélange `DB_USER` et `DB_USERNAME` selon les services (auth, study, ethics lisent
`DB_USER`) et fait dépendre ethics, pharmacy et ctc de study ; (3) Redis n'avait pas de mot de passe (corrigé : `REDIS_PASSWORD`, gateway et auth) tant que le
gateway n'a pas de variable pour le fournir ; (4) un module non déployé répond 502 au gateway (403 si le droit manque).

**Non vérifié : aucun build d'image, aucun `docker compose up`** (pas de Docker ici). Seule la cohérence statique est
contrôlée. Usage : `cd deploy && cp .env.example .env && docker compose --env-file bundles/ethics.env --env-file .env up -d`.
