# Modules vendables — API (auth-service)

Chaque hôpital (tenant) achète chaque module séparément. Le **socle** (auth, tenants, administration,
notifications, batch) est toujours actif et ne figure pas au catalogue.

**Modules de premier niveau** : `CTC` (Clinical Trial Center, cœur de la gestion des études, absorbe l'ancien `STUDY`),
`ETHICS`, `PHARMACY` (vendables seuls), `EXCHANGE`, `DOCUMENT`, `BILLING`.

**Sous-modules du CTC** (`parent_code = CTC`) : `CTC_PATIENTS`, `CTC_MONITORING`, `CTC_QUALITY`, `CTC_FINANCE`,
`CTC_STATISTICS`, `CTC_TRIALDESK`.

## Règle d'activation

Un module est **effectif** pour un tenant si, à la date du jour (fuseau `Europe/Brussels`) :

1. le module est en vente (`modules.active = true`),
2. le droit existe et `tenant_modules.active = true`,
3. si c'est un sous-module, son **parent est lui aussi effectif** (règle dérivée : désactiver `CTC` neutralise ses
   sous-modules sans modifier leurs droits),
4. `start_date <= aujourd'hui` et (`end_date` nulle ou `aujourd'hui <= end_date` — fin **incluse**).

## Endpoints

| Méthode | Chemin | Accès | Description |
|---|---|---|---|
| GET | `/api/v1/modules` | authentifié | Catalogue |
| GET | `/api/v1/modules/me` | authentifié | Modules effectifs du tenant courant (`TenantContext`, issu du JWT) |
| GET | `/api/v1/tenants/{id}/modules` | `ROLE_SUPER_ADMIN`, ou utilisateur du tenant `{id}` | Une ligne par module du catalogue (non souscrit = `active:false, effective:false`) |
| PUT | `/api/v1/tenants/{id}/modules/{code}` | `ROLE_SUPER_ADMIN` | Active / désactive (remplacement complet du droit) |

### PUT — corps

```json
{ "active": true, "startDate": "2026-01-01", "endDate": null, "options": { "maxStudies": 50 } }
```

- `active` obligatoire. `startDate` absent = aujourd'hui. `endDate` absent = sans échéance. `options` absent = aucune.
- Le PUT **remplace** le droit : pour réactiver un droit expiré, fournir une nouvelle `endDate` (ou aucune).
- Activer un sous-module exige que son parent soit effectif pour le tenant (sinon `400`). Désactiver un sous-module est toujours permis.
- Erreurs (ProblemDetail) : `400` validation / `endDate < startDate` / activation d'un module retiré de la vente ou sans parent effectif ;
  `403` non SUPER_ADMIN ; `404` tenant ou module inconnu.
- `{code}` est normalisé en majuscules.

### Réponse (`TenantModuleResponse`)

```json
{ "moduleCode": "ETHICS", "moduleName": "Comité d'Éthique", "active": true, "effective": true,
  "startDate": "2026-01-01", "endDate": null, "options": null }
```

## Claim JWT `modules`

L'access token contient `"modules": ["CTC","CTC_QUALITY","ETHICS"]` : codes des modules **effectifs**, triés, `[]` si aucun.
Calculée au login **et recalculée à chaque refresh** (rotation). Une désactivation n'est donc visible qu'au
plus tard à l'expiration de l'access token en cours (15 min par défaut). **Claim absente (ancien token) = aucun
droit** sur les modules vendables : `JwtService.extractModules(token)` renvoie une liste vide.

## Contrôle au gateway

`ModuleAccessFilter` (après `GlobalJwtFilter`) lit la claim `modules` et applique les règles de
`clinitrak.gateway.modules.rules` (première correspondance, motifs précis d'abord). Module absent → `403`
ProblemDetail `https://clinitrak.be/problems/module-not-licensed` avec la propriété `module`. Un chemin sans règle
appartient au socle. Le header `X-User-Modules` (codes séparés par des virgules) est propagé aux services aval.
Toute nouvelle route vendable doit recevoir une règle. `EXCHANGE` est déclaré mais `enforced: false` : les JWT
externes (ADR-002) n'ont pas de claim `modules`. Interrupteur : `MODULE_ACCESS_ENABLED`.

## Gestion des tenants (SUPER_ADMIN)

auth-service est propriétaire des tenants et de leurs modules (admin-service lui délègue).

| Méthode | Chemin | Description |
|---|---|---|
| POST | `/api/v1/tenants` | Crée un tenant `{slug, name, domain?, contactEmail?, moduleCodes?}` et active ses modules (parents avant enfants) en une transaction. 400 si le slug existe, 404 si un code est inconnu |
| GET | `/api/v1/tenants` | Liste des tenants avec `activeModules` (codes effectifs) |

## Licence et installation locale (chantier 6, étapes 6.1 à 6.3)

`clinitrak.deployment.mode` (`CLINITRAK_DEPLOYMENT_MODE`) : `SAAS` (défaut, droits dans `tenant_modules`) ou `ON_PREMISE`
(droits issus d'un fichier de licence signé). La claim `modules` et le gateway ne changent pas.

| Propriété | Variable | Défaut |
|---|---|---|
| `license-file` | `CLINITRAK_LICENSE_FILE` | `./license/clinitrak.license` |
| `public-key` | `CLINITRAK_LICENSE_PUBLIC_KEY` | (Ed25519, X.509 DER en Base64) |
| `grace-days` | `CLINITRAK_LICENSE_GRACE_DAYS` | 30 |
| `read-only-days` | `CLINITRAK_LICENSE_READ_ONLY_DAYS` | 60 |

**Cycle** : fin de licence incluse (ACTIVE) → 30 jours de grâce (fonctionnement normal) → 60 jours de lecture seule
(claim JWT `readOnly: true`, le gateway refuse toute écriture : 403 `license-read-only`, GET/HEAD/OPTIONS passent, les
données restent consultables et exportables) → EXPIRED (modules refusés). Un module avec `validUntil` propre s'arrête à
cette date, sans grâce.

**Endpoints (SUPER_ADMIN)** : `GET /api/v1/license` (état, jours restants, modules) ; `POST /api/v1/license`
`{"license":"<JWS>"}` (installation locale uniquement ; vérifie la signature, refuse un autre tenant, écrit le fichier,
crée le tenant au besoin ; 409 en SaaS). En ON_PREMISE, `PUT /api/v1/tenants/{id}/modules/{code}` et
`POST /api/v1/tenants` répondent **409** : seule une nouvelle licence modifie les droits.

**Licence** : JWS compact EdDSA ; charge utile `sub` (id), `customer`, `tenantSlug`, `validFrom`, `validUntil`, `modules`
`[{code, validUntil?, options?}]`, `limits` (informatif en v1). Émission : `scripts/license/LicenseTool.java`
(`java scripts/license/LicenseTool.java genkey <dossier>` puis `issue …`). La clé privée reste chez le vendeur, hors git.

Limites connues : un recul de l'horloge système n'est pas détecté ; pas de révocation avant l'échéance ; le contrôle
d'expiration est effectif à l'émission du jeton d'accès (≤ 15 min de latence).

## Authentification de service à service (jeton de service)

Les services s'authentifient auprès d'auth-service par **client credentials** et reçoivent un JWT de **5 minutes**
(`SERVICE_TOKEN_TTL_SECONDS`), limité à **un tenant** et aux **rôles de leur client**.

- Clients : `clinitrak.security.service-auth.clients[i]` = `client-id`, `secret-hash` (**BCrypt**, jamais en clair), `roles`
  (ex. `ROLE_SERVICE_BATCH`). Liste vide par défaut : aucun service ne peut s'authentifier.
- `POST /internal/v1/service-token` `{clientId, clientSecret, tenantId}` → `{accessToken, expiresInSeconds}` ;
  `POST /internal/v1/service-tenants` → tenants actifs avec `modules` ; `POST /internal/v1/service-recipients`
  `{…, tenantId, role}` → `[{userId, email}]`. Toute erreur répond 401 sans détail. **Le gateway n'expose aucune
  route `/internal/**`** : joignables uniquement sur le réseau interne.
- Le jeton a la forme d'un JWT utilisateur (`sub` = `service:<client>`, `tenantId`, `roles`, `modules`, `typ: service`)
  : les services aval le valident déjà. Les droits viennent des rôles : `ROLE_SERVICE_BATCH` est accepté par
  `GET /api/v1/pharmacy/alerts` et `POST /api/v1/notifications/send` seulement.
- batch-service : `SERVICE_CLIENT_SECRET` (secret en clair de son client) et `AUTH_SERVICE_URL`. Le rapport hebdomadaire
  boucle sur les tenants ayant `PHARMACY`, lit leurs alertes et notifie les vrais pharmaciens (`ROLE_PHARMACIST`).
  Les jobs nocturne et mensuel restent des maquettes désactivées.
- Générer un hash : `htpasswd -bnBC 12 "" '<secret>' | tr -d ':\n' | sed 's/$2y/$2a/'`.
- Limites : pas encore de limitation de débit sur `/internal/**` (secrets longs et aléatoires requis) ; exchange-service
  et l'invitation d'utilisateurs n'utilisent pas encore ce mécanisme.

### EXCHANGE : contrôle dans exchange-service

Les utilisateurs externes n'ont pas de tenant dans leur JWT (ADR-002) : le gateway ne peut pas imposer le module
(règle `enforced: false`). `ExchangeModuleFilter` (exchange-service) refuse donc tout appel `/api/v1/exchange/**`
d'un tenant sans module `EXCHANGE`, sauf `/auth/**` et `/public/**` (inscription, connexion, pages publiques) :
- jeton interne valide → claim `modules` ; sinon `X-Tenant-ID` ou sous-domaine → annuaire d'auth-service
  (`/internal/v1/service-tenants`, identité de service `exchange-service`, cache 60 s) ;
- tenant inconnu → 403, tenant non identifié → 400, annuaire indisponible → **503 (fail closed)**.
- Configuration : `SERVICE_CLIENT_SECRET`, `AUTH_SERVICE_URL`, `MODULE_ACCESS_ENABLED` ; déclarer le client
  `exchange-service` (hash BCrypt, **aucun rôle**) dans `clinitrak.security.service-auth.clients`.
- Constat : inscription et connexion des externes ne sont pas rattachées à un tenant (email unique global).

## Invitation d'utilisateurs

Flux : un administrateur invite → lien à usage unique envoyé par email → l'invité choisit son mot de passe → le compte
est créé. Le compte n'existe qu'à l'acceptation.

| Méthode | Chemin | Accès | Description |
|---|---|---|---|
| POST | `/api/v1/tenants/{tenantId}/invitations` | SUPER_ADMIN (tout tenant) ou ADMIN_TENANT (son tenant) | `{email, firstName, lastName, roles[]}` → 201 `{id, email, roles, expiresAt, emailSent}`. Remplace (révoque) une invitation en cours du même email. Refus 400 : `ROLE_SUPER_ADMIN`, rôle inconnu, email déjà inscrit |
| POST | `/api/v1/auth/invitations/accept` | public (le jeton fait foi) | `{token, password}` → 201 `{email}` ; 400 `Invitation invalide ou expirée` (message unique : inconnu, expiré, déjà utilisé, révoqué) |
| POST | `/api/v1/admin/tenants/{id}/users/invite` | admin-service | Délègue à auth-service avec un seul rôle (`role`) ; statut `INVITATION_SENT` ou `INVITATION_CREATED_EMAIL_FAILED` |

- Jeton : 32 octets aléatoires (Base64 URL), **jamais stocké ni journalisé** (SHA-256 en base, table `invitations`, V4),
  validité 7 jours (`clinitrak.invitations.ttl-days`). Il n'est **jamais renvoyé par l'API** : il n'existe que dans l'email.
- Email : notification-service (`USER_INVITED`, template `user-invited`) avec un jeton de service émis par auth-service
  (rôle `ROLE_SERVICE_AUTH`, 5 min). Lien : `clinitrak.invitations.accept-url` (défaut
  `http://localhost:4200/accept-invitation?token=…`) — **page à créer côté frontend** (appelle `/auth/invitations/accept`).
- Un envoi échoué (`emailSent: false`) n'annule pas l'invitation : relancer l'invitation pour la renvoyer.
- Sans SMTP (bundle minimal) il n'y a aucun moyen de recevoir le lien : prévoir un SMTP ou une procédure de repli.

## Signature asymétrique des JWT (clé privée uniquement dans auth-service)

Jusqu'ici tous les services partageaient le secret HMAC `JWT_SECRET` : un service compromis pouvait forger n'importe quel
jeton. Désormais **auth-service signe en EdDSA (Ed25519)** et les autres services ne détiennent que la **clé publique**.

| Variable | Où | Format |
|---|---|---|
| `JWT_PRIVATE_KEY` | auth-service uniquement | PKCS#8 DER, Base64 |
| `JWT_PUBLIC_KEY` | auth-service et tous les services qui valident (gateway, study, ethics, ctc, pharmacy, exchange, document, notification, batch, admin) | X.509 DER, Base64 |

- Si `JWT_PUBLIC_KEY` est renseignée dans un service : vérification EdDSA **sans repli HMAC** (un jeton HS256 est refusé).
  Si elle est vide : HMAC historique avec `JWT_SECRET` (compatibilité, développement). Une seule des deux clés côté
  auth-service, ou une clé illisible, empêche le démarrage.
- Exception : les jetons des utilisateurs **externes** d'exchange (`EXCHANGE_JWT_SECRET`, ADR-002) restent en HMAC, émis
  et vérifiés par exchange-service seul.
- `deploy/install.sh` génère la paire (openssl). Génération manuelle :
  `openssl genpkey -algorithm ed25519 -outform DER | base64 -w0` (privée), puis
  `openssl pkey -inform DER -pubout -outform DER | base64 -w0` (publique, depuis la même clé).
- Migration d'un environnement existant : déployer d'abord les services avec `JWT_PUBLIC_KEY` vide (rien ne change),
  puis renseigner la paire dans auth-service **et** la clé publique dans tous les autres en même temps ; les sessions
  existantes sont invalidées (reconnexion).
- Non vérifié : aucun démarrage réel ni appel de bout en bout avec un jeton émis par auth-service (unitaire seulement).

## Option `CUSTOM_FIELDS` et règles `writeOnly`

Catalogue : `CUSTOM_FIELDS` (module racine, V5). Une règle gateway peut porter `writeOnly: true` : elle ne s'applique alors
qu'aux écritures (POST/PUT/PATCH/DELETE) et les lectures passent à la règle suivante. Voir `docs/api/custom-fields.md`.

## Limitation de débit (auth-service)

`SensitiveEndpointRateLimiter` : 30 requêtes / 60 s par adresse et par groupe (`/internal/**`, acceptation d'invitation,
login/refresh), 429 `Retry-After` au-delà. En mémoire, par instance. Réglage : `CLINITRAK_RATE_LIMIT_ENABLED|MAX|WINDOW`.
