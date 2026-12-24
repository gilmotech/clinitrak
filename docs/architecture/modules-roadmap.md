# Modules vendables — feuille de route

Objectif : vendre chaque partie séparément (un CE seul, une pharmacie seule, un CTC avec ses sous-modules).
Catalogue et règles : [docs/api/modules.md](../api/modules.md).

| # | Chantier | Contenu | État |
|---|---|---|---|
| 1 | Catalogue et droits par tenant | Tables `modules` / `tenant_modules`, sous-modules (`parent_code`), API, claim JWT `modules` | fait (auth-service) |
| 2 | Contrôle au gateway | `ModuleAccessFilter` + règles `clinitrak.gateway.modules.rules` (chemin → module), 403 `module-not-licensed` ; header `X-User-Modules` propagé ; routes `/api/v1/modules/**` et `/api/v1/tenants/**` vers auth-service. EXCHANGE non appliqué (JWT externe sans claim) | fait (gateway) |
| 3 | Découplage et intégration | ETHICS, PHARMACY (et CTC) sans dépendance Feign obligatoire vers study-service ; **règle d'intégration** (partage de l'étude) active seulement si les deux modules sont effectifs, **mode autonome** sinon (saisie manuelle / champs configurables) | référentiels d'études locaux faits (ethics `ethics_studies`, pharmacy `pharmacy_studies`, `StudyInfoResolver`, client mort retiré) — reste : lien Éthique ↔ Pharmacie quand les deux sont souscrits, champs configurables (chantier 5), batch → pharmacy |
| 4 | Frontend et administration | Menu et routes pilotés par `/modules/me` ; écran d'activation par tenant | à faire |
| 5 | Champs configurables | `field_definitions` par tenant et type d'objet, valeurs en JSONB, champs système non supprimables, rôles par champ, drapeau RGPD, versionnage ; module partagé + formulaires dynamiques ; peut devenir une option payante (`tenant_modules.options`) | à faire |

Les chantiers 3 et 5 sont liés : en mode autonome, les informations normalement reprises du module voisin (étude pour la
pharmacie ou l'éthique) se saisissent à la main ou via des champs configurables.

## Ajouts demandés (à planifier)

- **Authentification Microsoft Entra (SSO)** : mode de connexion supplémentaire d'auth-service, configurable par hôpital (tenant).
- **datacollecte** : application de collecte de données à ajouter comme module vendable du catalogue (existante à intégrer ou à créer : à préciser).
