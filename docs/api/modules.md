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
