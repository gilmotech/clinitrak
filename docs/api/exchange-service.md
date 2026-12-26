# Exchange Service API

**Port** : 8086
**Base URL** : `/api/v1/exchange`
**Auth** : Voir détail par endpoint (JWT externe ou JWT interne)
**Tenant** : Header `X-Tenant-ID` requis sur les endpoints internes

## Contexte fonctionnel

Le service Exchange est le portail public destiné aux partenaires externes (sponsors, CROs,
investigateurs extérieurs). Il expose deux plans d'authentification distincts :

- **JWT externe** : généré par `ExchangeJwtService` via la clé `EXCHANGE_JWT_SECRET` — pour
  les utilisateurs externes enregistrés dans ce service
- **JWT interne** : généré par `auth-service` via la clé `JWT_SECRET` — pour le personnel
  interne CliniTrak qui consulte les demandes reçues

---

## Enums de référence

| Enum | Valeurs |
|------|---------|
| `ExternalUserRole` | `COMPANY`, `INVESTIGATOR`, `CE_REQUESTOR` |
| `TargetModule` | `CE`, `CTC` |
| `ExchangeRequestType` | `NEW_STUDY`, `AMENDMENT`, `EXTENSION`, `INFORMATION` |
| `ExchangeStatus` | `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `ACCEPTED`, `REJECTED`, `MORE_INFO` |
| `SenderType` | `INTERNAL`, `EXTERNAL` |

---

## Endpoints — Authentification externe (publics)

### POST /api/v1/exchange/auth/register

**Description** : Inscription d'un utilisateur externe. Après validation de la transaction, un e-mail de
vérification est envoyé de façon asynchrone (MailHog en développement) ; une panne SMTP n'annule pas
l'inscription (utiliser `resend-verification`). Le lien est `<portal-url>/exchange/verify?token=<jeton>`, valable
24 h, à usage unique ; le mot de passe et le jeton ne sont jamais journalisés.
**Accès** : Public (pas de JWT requis)
**Request Body** :
```json
{
  "email": "string",
  "password": "string",
  "firstName": "string",
  "lastName": "string",
  "organization": "string",
  "role": "COMPANY | INVESTIGATOR | CE_REQUESTOR"
}
```
**Response 201** :
```json
{
  "id": "uuid",
  "email": "string",
  "firstName": "string",
  "lastName": "string",
  "organization": "string",
  "role": "ExternalUserRole",
  "verifiedEmail": false,
  "createdAt": "ISO-8601"
}
```
**Erreurs** :
- `400` : Validation échouée (email invalide, mot de passe trop court)
- `409` : Email déjà enregistré

---

### POST /api/v1/exchange/auth/login

**Description** : Connexion d'un utilisateur externe. Retourne un JWT externe signé avec
`EXCHANGE_JWT_SECRET`. L'email doit avoir été vérifié au préalable.
**Accès** : Public
**Request Body** :
```json
{
  "email": "string",
  "password": "string"
}
```
**Response 200** :
```json
{
  "accessToken": "string",
  "tokenType": "Bearer",
  "user": {
    "id": "uuid",
    "email": "string",
    "firstName": "string",
    "lastName": "string",
    "organization": "string",
    "role": "ExternalUserRole",
    "verifiedEmail": true
  }
}
```
**Erreurs** :
- `401` : Identifiants incorrects ou email non vérifié
- `403` : Compte suspendu

---

### GET /api/v1/exchange/auth/verify/{token}

**Description** : Vérification de l'adresse email via le token reçu par mail.
**Accès** : Public
**Path Params** :
- `token` : UUID du token de vérification (envoyé par email)

**Response 200** :
```json
{
  "id": "uuid",
  "email": "string",
  "verifiedEmail": true
}
```
**Erreurs** :
- `404` : Token invalide, expiré (24 h par défaut) ou déjà utilisé

---

### POST /api/v1/exchange/auth/resend-verification

**Description** : Renvoie le courriel de vérification avec un **nouveau** jeton (l'ancien est invalidé).
**Accès** : Public
**Request Body** : `{ "email": "string" }`
**Response 202** (identique que l'adresse existe, soit déjà vérifiée ou inconnue) :
```json
{ "message": "Si un compte non vérifié existe pour cette adresse, un nouveau courriel vient d'être envoyé." }
```
**Limite de débit** : un envoi par adresse et par 60 s (en mémoire, par instance) ; les appels suivants reçoivent la même réponse 202 sans envoi.

**Configuration** (exchange-service) : `MAIL_HOST` (défaut `localhost`), `MAIL_PORT` (`1025`), `MAIL_USERNAME`, `MAIL_PASSWORD`,
`MAIL_SMTP_AUTH`, `MAIL_STARTTLS`, `EXCHANGE_PORTAL_URL` (`clinitrak.exchange.portal-url`, défaut `http://localhost:4200`),
`EXCHANGE_MAIL_FROM` (`no-reply@clinitrak.be`), `EXCHANGE_VERIFICATION_TTL` (`24h`).

---

## Endpoints — Demandes (JWT externe requis)

Le JWT externe doit être passé en header `Authorization: Bearer <token>`.
Le claim `externalUserId` est extrait du token pour identifier l'utilisateur.

### POST /api/v1/exchange/requests

**Description** : Crée une nouvelle demande en statut `DRAFT`.
**Accès** : JWT externe valide
**Request Body** :
```json
{
  "targetModule": "CE | CTC",
  "requestType": "NEW_STUDY | AMENDMENT | EXTENSION | INFORMATION",
  "title": "string",
  "description": "string"
}
```
**Response 201** :
```json
{
  "id": "uuid",
  "targetModule": "CE",
  "requestType": "NEW_STUDY",
  "title": "string",
  "description": "string",
  "status": "DRAFT",
  "submittedBy": {
    "id": "uuid",
    "firstName": "string",
    "lastName": "string",
    "organization": "string"
  },
  "linkedStudyId": null,
  "documents": [],
  "messages": [],
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601"
}
```
**Erreurs** :
- `400` : Validation échouée
- `401` : JWT externe manquant ou invalide

---

### GET /api/v1/exchange/requests

**Description** : Liste toutes les demandes de l'utilisateur externe connecté.
**Accès** : JWT externe valide
**Response 200** : `ExchangeRequestResponse[]` (uniquement les demandes de l'utilisateur authentifié)

---

### GET /api/v1/exchange/requests/{id}

**Description** : Détail d'une demande avec ses documents et messages.
**Accès** : JWT externe valide (propriétaire de la demande)
**Response 200** : `ExchangeRequestResponse` avec les champs `documents` et `messages` remplis
**Erreurs** :
- `403` : La demande appartient à un autre utilisateur
- `404` : Demande introuvable

---

### POST /api/v1/exchange/requests/{id}/submit

**Description** : Soumet officiellement la demande (passage `DRAFT` → `SUBMITTED`).
**Accès** : JWT externe valide (propriétaire)
**Response 200** : `ExchangeRequestResponse` avec `status: "SUBMITTED"`
**Erreurs** :
- `400` : La demande n'est pas en statut `DRAFT`
- `403` : La demande appartient à un autre utilisateur
- `404` : Demande introuvable

---

### GET /api/v1/exchange/requests/{id}/messages

**Description** : Liste les messages de la messagerie associée à une demande.
**Accès** : JWT externe valide (propriétaire)
**Response 200** :
```json
[
  {
    "id": "uuid",
    "content": "string",
    "senderType": "INTERNAL | EXTERNAL",
    "senderId": "uuid",
    "attachmentPath": "string | null",
    "createdAt": "ISO-8601"
  }
]
```

---

### POST /api/v1/exchange/requests/{id}/messages

**Description** : Envoie un message dans la messagerie d'une demande.
**Accès** : JWT externe valide (propriétaire)
**Request Body** :
```json
{
  "content": "string",
  "attachmentPath": "string (optionnel)"
}
```
**Response 201** : `ExchangeMessageResponse`

---

## Endpoints — Internes (JWT interne requis)

Ces endpoints sont réservés au personnel CliniTrak authentifié via `auth-service`.

### GET /api/v1/exchange/internal/requests

**Description** : Liste toutes les demandes reçues pour le tenant courant.
**Accès** : `ROLE_CTC_MANAGER`, `ROLE_CE_MEMBER` (JWT interne + header `X-Tenant-ID`)
**Response 200** : `ExchangeRequestResponse[]` (toutes statuts, filtrées par tenant)

---

### PATCH /api/v1/exchange/internal/requests/{id}/status

**Description** : Met à jour le statut d'une demande (instruction côté interne).
**Accès** : `ROLE_CTC_MANAGER`, `ROLE_CE_MEMBER`
**Request Body** :
```json
{
  "status": "UNDER_REVIEW | ACCEPTED | REJECTED | MORE_INFO"
}
```
**Response 200** : `ExchangeRequestResponse` avec le nouveau statut
**Erreurs** :
- `409` : Transition de statut non autorisée (transitions internes : `SUBMITTED` → `UNDER_REVIEW`/`MORE_INFO`/`REJECTED` ; `UNDER_REVIEW` → `ACCEPTED`/`REJECTED`/`MORE_INFO` ; `MORE_INFO` → `UNDER_REVIEW`/`REJECTED` ; `DRAFT`, `ACCEPTED`, `REJECTED` sans sortie)
- `404` : Demande introuvable

Le corps ne porte **que** le statut : aucun motif ni message n'est enregistré avec lui. L'écran du personnel (`/exchange-requests`) envoie le message de « Demander des informations » et le motif de « Rejeter » par `POST /internal/requests/{id}/messages` avant de changer le statut.

---

### PUT /api/v1/exchange/requests/{id}/assignee

Attribue ou réattribue une demande soumise à un utilisateur interne. Rôles : `CTC_MANAGER`, `CTC_COORDINATOR`, `SUPER_ADMIN`.

Corps : `{ "userId": "<UUID de l'utilisateur interne>" }`. Réponse 200 : la demande (`assignedTo`, `assignedToName`). Erreurs : 400 utilisateur inconnu, inactif ou d'un autre établissement ; 404 demande inconnue ; 409 demande en brouillon ; 503 annuaire des utilisateurs indisponible. L'attribué reçoit un courriel (lien vers `/exchange-requests/{id}`, sans titre ni donnée du demandeur) sauf s'il s'attribue lui-même la demande. « Prendre en charge » (`SUBMITTED` → `UNDER_REVIEW`) fait de l'appelant le propriétaire. Le demandeur externe voit `assignedToName` (jamais `assignedTo` ni l'e-mail). `CE_SECRETARY`/`CE_COORDINATOR` : `GET /internal/requests` ne renvoie que leurs demandes, et la messagerie interne (`GET`/`POST /internal/requests/{id}/messages`) leur est ouverte pour ces seules demandes (404 sinon).

### Destinations d'échange (configurables par tenant)

Chaque tenant dispose de destinations : `CTC` (défaut, non désactivable), `ETHICS_COMMITTEE`, `PHARMACY`, `BILLING` (les deux dernières inactives tant que l'administrateur ne les ouvre pas), plus celles qu'il crée. Elles sont créées au premier accès du tenant.

| Méthode | Chemin | Rôles | Rôle |
|---|---|---|---|
| GET | `/api/v1/exchange/destinations` | tout utilisateur authentifié (externe : en-tête `X-Tenant-ID`) | destinations **actives** : `[{ "code", "label", "description" }]`, dans l'ordre d'affichage, sans rôles internes |
| GET | `/api/v1/exchange/admin/destinations` | ADMIN_TENANT, SUPER_ADMIN | toutes : `[{ "id", "code", "label", "description", "recipientRoles": ["ROLE_..."], "active", "sortOrder" }]` |
| POST | `/api/v1/exchange/admin/destinations` | idem | crée (201) : `{ "code": "^[A-Z][A-Z0-9_]{1,49}$", "label", "description?", "recipientRoles": [...], "sortOrder?", "active?" }` ; 409 code existant ; 400 rôle refusé |
| PUT | `/api/v1/exchange/admin/destinations/{id}` | idem | modifie `{ "label", "description?", "recipientRoles", "sortOrder", "active" }` (le code ne change pas) ; 409 si on désactive CTC ; 404 hors tenant |

Rôles destinataires acceptés (préfixe `ROLE_` facultatif) : CTC_MANAGER, CTC_COORDINATOR, CE_MEMBER, CE_SECRETARY, CE_COORDINATOR, CTC_DESK, CTC_CRA, CTC_PM, CTC_COFI, PHARMACIST, INVESTIGATOR. Jamais SUPER_ADMIN, ADMIN_TENANT ni EXTERNAL. Il n'y a pas de suppression : une destination se désactive (elle n'est plus proposée, ses demandes restent traitables).

`POST /api/v1/exchange/requests` accepte `"destination": "<code>"` (absent = `CTC`, inconnu ou inactif = 400). Toutes les vues de demande renvoient `destination` (code) et `destinationLabel`, non modifiables après création.

Visibilité et droits : une demande soumise (hors brouillon) d'une destination est la file commune des utilisateurs dont un rôle figure dans ses `recipientRoles` : ils la voient dans `GET /internal/requests`, la prennent en charge (SUBMITTED vers UNDER_REVIEW, qui les attribue), changent son statut, écrivent dans la messagerie, rendent des avis et la lient à une étude (`PATCH /internal/requests/{id}/link-study`, uniquement après `ACCEPTED`). Un rôle hors file ne voit que les demandes qui lui sont attribuées (lecture, messagerie, avis ; statut et lien : 403). CTC_MANAGER, CTC_COORDINATOR, CE_MEMBER et SUPER_ADMIN gardent l'accès à toutes les destinations ; l'(ré)attribution reste réservée à CTC_MANAGER, CTC_COORDINATOR et SUPER_ADMIN ; la création d'étude reste réservée au CTC. À la soumission, chaque utilisateur actif d'un rôle destinataire reçoit un courriel (lien et libellé de la destination seulement, un seul par utilisateur).

Droits de l'appelant (vue interne, liste et réponses de statut / attribution / lien d'étude) : `canProcess` (prendre en charge, changer le statut, lier à une étude), `canOpine` (rendre un avis) et `canAssign` ((ré)attribuer). Calculés par demande pour l'appelant, toujours `false` en vue externe ; les endpoints re-contrôlent les droits.

### Avis officiels du comité (`/api/v1/exchange/requests/{id}/opinions`)

Flux : le responsable CTC prend la demande en charge puis la transmet au CE en l'attribuant (`PUT /requests/{id}/assignee`) à un secrétaire ou coordinateur CE, qui peut alors utiliser la messagerie et rendre des avis.

- `POST` (201) : corps `{ "verdict": "FAVORABLE|UNFAVORABLE|COMPLEMENT_REQUIRED", "comment": "<obligatoire, 4000 car. max>" }`. Rôles : SUPER_ADMIN et les rôles de file (CE_SECRETARY, CE_COORDINATOR, PHARMACIST, CTC_COFI, CTC_DESK, CTC_CRA, CTC_PM, INVESTIGATOR) **pour une demande de la file de leur destination ou qui leur est attribuée** (404 sinon) ; jamais CTC_MANAGER / CTC_COORDINATOR. 400 corps invalide ; 409 demande en brouillon, `ACCEPTED` ou `REJECTED`.
- `GET` (200) : liste chronologique `[{ "id", "authorName", "verdict", "comment", "createdAt" }]`. Rôles : CTC_MANAGER, CTC_COORDINATOR, SUPER_ADMIN (toute demande du tenant), CE_MEMBER, et les rôles de file (file de leur destination ou demandes attribuées ; 404 sinon).
- Les avis sont immuables : un nouvel avis s'ajoute, l'historique est conservé.
- `ExchangeRequestResponse` (interne) : `assignedBy`, `assignedByName`, `latestOpinionVerdict`, `opinionsCount`, `committeeOpinionReceived`. Vue externe : seulement `committeeOpinionReceived` (booléen) ; `latestOpinionVerdict` et `assignedBy*` sont `null`, `opinionsCount` vaut 0.
- L'auteur de l'attribution est prévenu par courriel (lien seul) à la création d'un avis.

### PATCH /api/v1/exchange/internal/requests/{id}/link-study

**Description** : Associe une étude CliniTrak à la demande externe (après acceptation).
**Accès** : `ROLE_CTC_MANAGER`, `ROLE_CE_MEMBER`
**Request Body** :
```json
{
  "studyId": "uuid"
}
```
**Response 200** : `ExchangeRequestResponse` avec `internalStudyId` renseigné ; `409` si la demande n'est pas `ACCEPTED`

**Écran du personnel** : lecture unitaire (`GET /internal/requests/{id}`) et filtres n'existent pas (l'écran filtre et pagine la liste côté client) ; les documents sont listés (`documents`) mais aucun point d'accès interne ne permet de les télécharger.

---

## Champs configurables (type `EXCHANGE_REQUEST`)

Les demandes d'échange portent des champs configurables (module `custom-fields`, colonne JSONB `exchange_requests.custom_fields`, migration `V2__custom_fields.sql`). `POST /requests` accepte `customFields: { "<clé>": valeur }` ; toutes les réponses de demande renvoient `customFields`, **filtré selon l'appelant**.

**Interne** (JWT interne ; rôles `CTC_MANAGER`, `CE_MEMBER`, `SUPER_ADMIN`, `ADMIN_TENANT`) : API générique de la bibliothèque, sous `/api/v1/exchange` :
- `GET|POST /field-definitions`, `PUT|DELETE /field-definitions/{id}` (définitions ; POST/PUT/DELETE : `SUPER_ADMIN`/`ADMIN_TENANT` + option `CUSTOM_FIELDS` à la passerelle) ;
- `GET /custom-values/EXCHANGE_REQUEST/{id}`, `PUT` (`{ "customFields": {…} }`; écriture : `CTC_MANAGER`, `CE_MEMBER`, admins), `GET …/search?key=&value=`.
Cette API générique est **fermée aux externes** (règle `SecurityConfig` : elle ne sait pas limiter un appelant à « ses » demandes).

**Externe** (JWT externe, propriétaire de la demande seulement) :
- `GET /api/v1/exchange/requests/custom-field-definitions` : champs ouverts à mon rôle externe (`fieldKey, label, helpText, type, required, choices, rules, displayOrder, writable`) ; vide par défaut.
- `GET /api/v1/exchange/requests/{id}/custom-values` : valeurs visibles pour mon rôle (403 si la demande n'est pas la mienne, 404 si autre tenant).
- `PUT /api/v1/exchange/requests/{id}/custom-values` (`{ "customFields": {…} }`) : écrit mes champs ; 409 si la demande n'est ni `DRAFT` ni `MORE_INFO` ; 400 (sans écho des valeurs) si invalide.

**Règles d'exposition aux externes** (différentes du reste de la plateforme, où une liste vide veut dire « tous ») :
1. Un champ n'est visible (resp. saisissable) par un externe que si `readRoles` (resp. `writeRoles`) contient **explicitement** son rôle : `ROLE_EXTERNAL_COMPANY`, `ROLE_EXTERNAL_INVESTIGATOR` ou `ROLE_EXTERNAL_CE_REQUESTOR`. **Liste vide = aucun externe** ; le champ est invisible par défaut.
2. Jamais un champ `sensitive`, inactif ou système, même listé explicitement.
3. Un champ interdit (inexistant, interne, sensible) donne le même message « champ inconnu ». Les valeurs des champs qu'il ne peut pas écrire restent intactes.
4. Pour qu'un champ ouvert à un externe reste visible du personnel, l'administrateur doit **aussi** lister les rôles internes dans `readRoles`/`writeRoles` (une liste non vide exclut les autres rôles ; seul `SUPER_ADMIN` n'est jamais restreint).
5. Les définitions sont lues sous l'UUID du tenant (clé sous laquelle un administrateur les crée), résolu depuis le slug de `X-Tenant-ID` via l'annuaire d'auth-service ; tenant inconnu = aucun champ.

### Rattachement des demandes au tenant canonique (UUID)

> **Ce changement touche des données existantes** (voir « Anciennes données » ci-dessous).

- **Création** : le tenant désigné par l'externe (slug de `X-Tenant-ID`) est résolu dans l'annuaire d'auth-service et la demande (ses messages, ses documents) est stockée avec l'**UUID** du tenant, la clé utilisée par l'API interne et par `custom-values`. Aucun repli sur le slug : en-tête absent = **400**, établissement inconnu = **404**, annuaire indisponible = **503**. Un UUID fourni par le client est lui aussi vérifié dans l'annuaire.
- **Lecture externe** : la requête filtre sur `tenant_id IN (UUID, slug)` du seul tenant résolu, puis contrôle le propriétaire (autre tenant : 404 ; autre propriétaire : 403).
- **Lecture interne** (`GET /internal/requests`, statut, lien étude, messages) : UUID du jeton, plus le slug du même tenant s'il est connu (l'annuaire indisponible ne fait pas échouer l'appel : lecture limitée à l'UUID).
- **Anciennes données** : les demandes créées avant ce correctif portent `tenant_id` = slug. Elles restent lisibles (tolérance ci-dessus) mais l'API générique `custom-values` (bibliothèque, filtre strict sur l'UUID) ne les retrouve pas tant qu'elles ne sont pas rattachées. Aucune migration SQL : la correspondance slug → UUID n'existe que dans la base d'auth-service.
- **Procédure de rattachement** (par établissement, idempotente) : un `ADMIN_TENANT` ou `SUPER_ADMIN` appelle `POST /api/v1/exchange/admin/tenant-reattachment` avec son jeton interne. Le service réécrit `tenant_id` = UUID pour les demandes, messages et documents (supprimés logiquement compris) portant le slug **du tenant du jeton** et rien d'autre ; réponse `{ "requests": n, "messages": n, "documents": n }`, `0` partout si tout est déjà rattaché. À exécuter une fois par établissement après déploiement, puis à vérifier avec `GET /internal/requests`. Aucun corps de requête : le tenant ne peut pas être choisi par l'appelant.
- **Rôles des champs** : `clinitrak.fields.write-roles.EXCHANGE_REQUEST` (`ROLE_CTC_MANAGER,ROLE_CE_MEMBER`) est identique aux rôles des endpoints internes d'exchange-service (`@PreAuthorize` et `SecurityConfig` : `CTC_MANAGER`, `CE_MEMBER`, `SUPER_ADMIN`) ; un test (`ExchangeFieldRolesAlignmentTest`) le garantit. À noter : les rôles `ROLE_CE_SECRETARY` / `ROLE_CE_COORDINATOR` (ceux du frontend et des autres services) n'ont **aucun accès** aux endpoints internes d'exchange ; ouvrir ces endpoints à ces rôles est une décision métier distincte, non prise ici.

## Règles métier (audit)

- **Statuts (interne)** : `SUBMITTED` → `UNDER_REVIEW`, `MORE_INFO` ou `REJECTED` ; `UNDER_REVIEW` → `ACCEPTED`, `REJECTED` ou `MORE_INFO` ; `MORE_INFO` → `UNDER_REVIEW` ou `REJECTED`. `ACCEPTED` et `REJECTED` sont finaux, `DRAFT` n'est jamais une cible (la soumission passe par `/submit`). Autre transition → **409**. (Règles par défaut, à valider par le métier.)
- **Lien à une étude** (`link-study`) : seulement sur une demande `ACCEPTED` (409 sinon) ; `studyId` obligatoire (400).
- **Messagerie** : un utilisateur externe ne lit et n'écrit que dans **ses** demandes (403 sinon — auparavant tout externe du tenant pouvait lire les messages de n'importe quelle demande) ; elle est fermée pour un brouillon et une demande `ACCEPTED`/`REJECTED` (409). Nouveaux endpoints internes `GET` et `POST /api/v1/exchange/internal/requests/{id}/messages` (expéditeur = utilisateur authentifié, `SenderType.INTERNAL`), qui n'existaient pas : le personnel ne pouvait pas répondre.
- **Connexion** : compte inconnu et mot de passe faux renvoient la même réponse **401** « Identifiants incorrects ». Le jeton de vérification d'e-mail n'est plus écrit dans les journaux.
- Corps `{"status": ...}` et `{"studyId": ...}` désormais validés (statut inconnu → 400 au lieu de 500).

### Limites connues

- **E-mail de vérification** : envoyé par exchange-service lui-même (JavaMail, comme ethics-service), pas par notification-service. Aucun SMTP réel testé ; la limite de débit du renvoi est en mémoire (par instance).
- **Les comptes externes ne sont pas rattachés à un tenant** : un même compte peut agir sur tout établissement qui a le module EXCHANGE (le tenant vient de l'en-tête `X-Tenant-ID`). Décision de rattachement à prendre.
- Aucun endpoint de dépôt/téléchargement de documents (l'entité `ExchangeDocument` existe, sans API).
- Les rôles internes `CTC_MANAGER`, `CE_MEMBER` ne sont pas segmentés par module cible (un membre CE voit aussi les demandes CTC).

## Architecture sécurité

```
ExternalUser --(EXCHANGE_JWT_SECRET)--> JWT externe --> ExchangeJwtFilter
InternalUser --(JWT_SECRET)-----------► JWT interne --> JwtAuthenticationFilter (partagé)
```

- Le claim `externalUserId` (UUID) identifie l'utilisateur externe dans le JWT externe
- Les deux types de JWT coexistent sans conflit grâce à des filtres séparés
- Le token externe n'est pas reconnu par les endpoints internes, et vice versa

---

## Variables d'environnement requises

| Variable | Description | Défaut dev |
|----------|-------------|------------|
| `EXCHANGE_DB_NAME` | Nom de la base PostgreSQL | `clinitrak_exchange` |
| `EXCHANGE_JWT_SECRET` | Clé secrète JWT externe (min 256 bits) | `changeme-exchange-secret-...` |
| `JWT_SECRET` | Clé JWT interne partagée | `changeme-clinitrak-...` |
| `MAIL_HOST` | Serveur SMTP | `mailhog` |
| `MAIL_PORT` | Port SMTP | `1025` |
