# Auth Service API

*Dernière mise à jour : 2026-05-09 (Session 1)*

**Base URL** : `http://localhost:8081` (dev) / `https://api.clinitrak.be` (prod)
**Préfixe** : `/api/v1/auth`
**Auth** : Endpoints publics (pas de Bearer requis)
**Tenant** : Header `X-Tenant-ID` **obligatoire** sur tous les endpoints

**Swagger UI** : `http://localhost:8081/swagger-ui.html`
**OpenAPI JSON** : `http://localhost:8081/v3/api-docs`

---

## POST /api/v1/auth/login

Authentifie un utilisateur et retourne les tokens JWT.

**Headers requis** :
```
X-Tenant-ID: saintluc
Content-Type: application/json
```

**Request Body** :
```json
{
  "email": "marie.dupont@saintluc.be",
  "password": "P@ssw0rd!"
}
```

**Response 200 — Succès** :
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
  "refreshToken": "550e8400-e29b-41d4-a716-446655440000",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "marie.dupont@saintluc.be",
    "firstName": "Marie",
    "lastName": "Dupont",
    "tenantId": "00000000-0000-0000-0000-000000000001",
    "roles": ["ROLE_INVESTIGATOR"]
  }
}
```

**Erreurs** :
| Code | Cause |
|------|-------|
| 400 | Tenant non résolu (X-Tenant-ID manquant ou invalide) |
| 401 | Credentials invalides |
| 401 | Compte verrouillé (5 tentatives échouées) |
| 422 | Email ou password vide / format invalide |

---

## POST /api/v1/auth/refresh

Échange un refresh token contre un nouveau couple de tokens (rotation).

**Headers requis** :
```
X-Tenant-ID: saintluc
Content-Type: application/json
```

**Request Body** :
```json
{
  "refreshToken": "550e8400-e29b-41d4-a716-446655440000"
}
```

**Response 200** : identique à `/login`

**Erreurs** :
| Code | Cause |
|------|-------|
| 401 | Refresh token inconnu, révoqué ou expiré |

---

## POST /api/v1/auth/logout

Révoque tous les refresh tokens actifs de l'utilisateur courant.

**Headers requis** :
```
Authorization: Bearer <access_token>
X-Tenant-ID: saintluc
```

**Response 204** : No Content (succès silencieux)

---

## POST /api/v1/auth/register

Crée un nouveau compte utilisateur dans le tenant courant.

**Headers requis** :
```
X-Tenant-ID: saintluc
Content-Type: application/json
```

**Request Body** :
```json
{
  "email": "jean.martin@saintluc.be",
  "password": "P@ssw0rd!",
  "firstName": "Jean",
  "lastName": "Martin",
  "roleName": "ROLE_INVESTIGATOR"
}
```

**Response 201 — Créé** :
```json
{
  "message": "Compte créé avec succès",
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "email": "jean.martin@saintluc.be"
}
```

**Erreurs** :
| Code | Cause |
|------|-------|
| 400 | Données invalides (voir fieldErrors) |
| 400 | Tenant non résolu |
| 401 | Rôle demandé inconnu |
| 409 | Email déjà utilisé dans ce tenant |

---

## Payload JWT (access token)

```json
{
  "sub": "marie.dupont@saintluc.be",
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "tenantId": "00000000-0000-0000-0000-000000000001",
  "tenantSlug": "saintluc",
  "roles": ["ROLE_INVESTIGATOR"],
  "modules": ["CTC", "ETHICS", "STUDY"],
  "iat": 1715270400,
  "exp": 1715271300
}
```

`modules` : codes des modules vendables actifs du tenant (voir [modules.md](./modules.md)). Absente = aucun droit.

---

## Rôles disponibles

| Rôle | Description |
|------|-------------|
| `ROLE_SUPER_ADMIN` | Administrateur global de la plateforme |
| `ROLE_ADMIN_TENANT` | Administrateur d'un tenant |
| `ROLE_CE_SECRETARY` | Secrétariat Comité d'Éthique |
| `ROLE_CE_COORDINATOR` | Coordinateur CE |
| `ROLE_CTC_DESK` | Secrétariat CTC |
| `ROLE_CTC_CRA` | Clinical Research Associate |
| `ROLE_CTC_PM` | Project Manager CTC |
| `ROLE_CTC_COFI` | Coordinateur financier CTC |
| `ROLE_PHARMACIST` | Pharmacien responsable |
| `ROLE_INVESTIGATOR` | Investigateur principal / co-investigateur |
| `ROLE_EXTERNAL` | Collaborateur externe (lecture seule) |

---

## Format d'erreur (RFC 7807 ProblemDetail)

```json
{
  "type": "https://clinitrak.be/problems/authentication-error",
  "title": "Erreur d'authentification",
  "status": 401,
  "detail": "Identifiants invalides",
  "timestamp": "2026-05-09T10:30:00Z",
  "fieldErrors": {
    "email": "Format d'email invalide",
    "password": "Le mot de passe doit contenir entre 8 et 128 caractères"
  }
}
```


---

## Sécurité de l'enregistrement et tenant fixe (chantier 6)

- `POST /api/v1/auth/register` **n'est plus public** : SUPER_ADMIN (tout tenant, tout rôle) ou ADMIN_TENANT (son tenant
  uniquement, sans pouvoir accorder `ROLE_SUPER_ADMIN`) ; sinon 403. Publics : `login`, `refresh`, `health`,
  `invitations/accept`. `logout` exige une authentification. Pour inviter des utilisateurs, préférer les invitations
  (`docs/api/modules.md`).
- **Premier administrateur** : `CLINITRAK_BOOTSTRAP_ADMIN_EMAIL`, `CLINITRAK_BOOTSTRAP_ADMIN_PASSWORD` (min. 8 caractères),
  `CLINITRAK_BOOTSTRAP_TENANT_SLUG` (facultatif s'il n'y a qu'un tenant). Créé au démarrage seulement s'il n'existe aucun
  SUPER_ADMIN ; le mot de passe n'est jamais journalisé. Le retirer de l'environnement ensuite.
- **ON_PREMISE** : `X-Tenant-ID` devient facultatif (tenant de la licence) ; un tenant différent de celui de la licence
  est refusé (403 ProblemDetail « Tenant non autorisé »), y compris par sous-domaine.
- Scripts : `scripts/create-admin.sh` utilise `CLINITRAK_ADMIN_TOKEN` (jeton d'un SUPER_ADMIN) sinon indique les
  variables d'amorçage ; `scripts/demo-data.sh` se connecte avec `DEMO_ADMIN_EMAIL` / `DEMO_ADMIN_PASSWORD`.

## Liens externes du tenant (`/api/v1/tenant/links`)

| Méthode | Rôles | Corps / réponse |
|---|---|---|
| GET | tout utilisateur authentifié | `{"dataCollectUrl": "https://..."}` ; la clé est présente, à `null`, si aucun lien (jamais d'autre réglage du tenant) |
| PUT | ADMIN_TENANT, SUPER_ADMIN | `{"dataCollectUrl": "https://..." \| null \| ""}` ; vide ou nul supprime le lien ; 400 si l'adresse est refusée |

Validation : `https`, ou `http` vers `localhost`, `127.0.0.1`, `[::1]` ou `*.localhost` (développement) ; 500 caractères au plus ; ni identifiants dans l'adresse, ni espace ou caractère de contrôle ; `javascript:`, `data:`, `ftp:` et adresses relatives refusés. Stockage : clé `dataCollectUrl` du jsonb `Tenant.settings`.

## Libellés d'écran personnalisés (`/api/v1/tenants/me/labels`)

| Méthode | Rôle | Description |
|---|---|---|
| GET | utilisateur connecté | `{clé: texte}` des libellés redéfinis par le tenant courant |
| PUT | ADMIN_TENANT, SUPER_ADMIN | Corps `{ "labels": {clé: texte} }` — **remplacement complet** ; `{}` rétablit tous les défauts |

Validation (400 `ProblemDetail`) : clé `module.objet.champ` (minuscule en tête, 2 à 5 segments alphanumériques), texte de 1 à 80 caractères sans caractère de contrôle, 500 libellés maximum. Le serveur ne connaît pas le catalogue des clés (frontend) : une clé inconnue est stockée sans effet. Voir `docs/FRONTEND-LABELS.md`.
