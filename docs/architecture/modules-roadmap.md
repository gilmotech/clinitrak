# Modules vendables — feuille de route

Objectif : vendre chaque partie séparément (un CE seul, une pharmacie seule, un CTC avec ses sous-modules).
Catalogue et règles : [docs/api/modules.md](../api/modules.md).

| # | Chantier | Contenu | État |
|---|---|---|---|
| 1 | Catalogue et droits par tenant | Tables `modules` / `tenant_modules`, sous-modules (`parent_code`), API, claim JWT `modules` | fait (auth-service) |
| 2 | Contrôle au gateway | `ModuleAccessFilter` + règles `clinitrak.gateway.modules.rules` (chemin → module), 403 `module-not-licensed` ; header `X-User-Modules` propagé ; routes `/api/v1/modules/**` et `/api/v1/tenants/**` vers auth-service. EXCHANGE non appliqué (JWT externe sans claim) | fait (gateway) |
| 3 | Découplage et intégration | ETHICS, PHARMACY (et CTC) sans dépendance Feign obligatoire vers study-service ; **règle d'intégration** (partage de l'étude) active seulement si les deux modules sont effectifs, **mode autonome** sinon (saisie manuelle / champs configurables) | référentiels d'études locaux faits (ethics `ethics_studies`, pharmacy `pharmacy_studies`, `StudyInfoResolver`, client mort retiré) — reste : lien Éthique ↔ Pharmacie quand les deux sont souscrits, champs configurables (chantier 5), batch → pharmacy |
| 4 | Frontend et administration | Menu et routes pilotés par `/modules/me` ; écran d'activation par tenant | contrat API prêt (note de passation) ; frontend de cette branche = ancien, à faire sur la branche de refonte |
| 5 | Champs configurables | `field_definitions` par tenant et type d'objet, valeurs en JSONB, champs système non supprimables, rôles par champ, drapeau RGPD, versionnage ; module partagé + formulaires dynamiques ; peut devenir une option payante (`tenant_modules.options`) | socle fait (`custom-fields`, branché sur les études, voir `docs/api/custom-fields.md`) — reste ethics/pharmacy/ctc, option payante, formulaires frontend, RGPD (`sensitive`) |
| 6 | Vente SaaS et installation locale | Licence signée, sources de droits SaaS / ON_PREMISE, bundles, packaging, installateur, mises à jour, sauvegardes — plan : [chantier-6-deploiement-licence.md](./chantier-6-deploiement-licence.md) | plan rédigé, décisions à prendre |

Les chantiers 3 et 5 sont liés : en mode autonome, les informations normalement reprises du module voisin (étude pour la
pharmacie ou l'éthique) se saisissent à la main ou via des champs configurables.

## Ajouts demandés (à planifier)

- **Authentification Microsoft Entra (SSO)** : mode de connexion supplémentaire d'auth-service, configurable par hôpital (tenant).
- **datacollecte** : application de collecte de données à ajouter comme module vendable du catalogue (existante à intégrer ou à créer : à préciser).

## V2 — à faire

- **Pharmacie — catalogue de médicaments synchronisé avec la source officielle belge (SAM v2)**, lié aux médicaments
  d'étude (`pharmacy_drugs.catalog_id`) et aux composants des préparations (NaCl, etc.). Le moteur de synchronisation et
  la structure de provenance existent (`CatalogSyncService`, `POST /api/v1/pharmacy/catalog/sync`, colonnes `source`,
  `source_id`) ; **le connecteur SAM n'est pas écrit**. Prérequis, dans l'ordre :
  1. signer le contrat de licence réutilisateur de la base SAM (INAMI) — acte de l'organisation qui exploite CliniTrak ;
  2. obtenir l'accès aux exports SAM v2 via la plateforme eHealth et lire leur spécification (« SAM v2 export ») ;
  3. écrire le connecteur (médicaments, matières premières et formules magistrales APB, DCI/ATC) et décider du périmètre ;
  4. planifier la synchronisation dans `batch-service`.
  Détail : `docs/api/pharmacy-service.md`, section « Garder le catalogue à jour — source officielle belge (SAM v2) ».
  En attendant : catalogue géré par la pharmacie et import CSV/XLSX.

## Points ouverts découverts

- ~~admin-service avait sa propre table de tenants et son enum de modules~~ : résolu, auth-service est propriétaire
  (admin-service délègue, voir `docs/api/admin-service.md`). Reste : inviter un utilisateur est toujours simulé.
- **batch-service n'est pas tenant-aware** : jobs globaux, destinataire codé en dur, appel Feign vers
  `/api/v1/pharmacy/medications/alerts` qui n'existe pas (la route réelle est `/api/v1/pharmacy/alerts`). À reprendre :
  boucle sur les tenants ayant le module concerné.
- **exchange-service** doit émettre une claim `modules` (ou le gateway doit interroger auth-service) avant d'appliquer
  la règle EXCHANGE.
- **Entra (SSO)** : nécessite `spring-security-oauth2-jose` (absent du dépôt Maven local) et des décisions : configuration
  par hôpital (tenant Entra, client id), création automatique des comptes, correspondance groupes Entra → rôles.
- **datacollecte** : application existante ou à créer à préciser avant d'ajouter le module au catalogue.
- **Lien CTC ↔ Pharmacie / Éthique** : l'étude est partagée via study-service quand CTC est actif ; les données à
  échanger au-delà (ex. avis éthique favorable requis avant dispensation) sont des règles métier à définir.
