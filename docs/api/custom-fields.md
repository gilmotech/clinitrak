# Champs configurables (chantier 5)

Bibliothèque partagée `custom-fields` (module Maven, auto-configuration Spring) embarquée par chaque service qui porte
des objets personnalisables. **Branchée sur :**

| Type d'objet | Service | Entité | Chemin des définitions |
|---|---|---|---|
| `STUDY` | study-service | `ClinicalStudy` | `/api/v1/studies/field-definitions` |
| `ETHICS_REVIEW` | ethics-service | `EthicsReview` | `/api/v1/ethics/field-definitions` |
| `DRUG` | pharmacy-service | `InvestigationalDrug` | `/api/v1/pharmacy/field-definitions` |
| `CTC_STUDY` | ctc-service | `SponsorCUSLStudy` | `/api/v1/ctc/field-definitions` |

Valeurs modifiables après création : études (PUT) et dossiers CTC (nouveau `PUT /api/v1/ctc/sponsor-studies/{id}`,
`ROLE_CTC_MANAGER`). **Règle : ces quatre types sont aussi branchés sur l'API générique `custom-values`** (voir plus bas), ce qui
rend leurs valeurs modifiables après création, y compris pour l'avis CE et le médicament (qui n'ont pas d'endpoint de mise à jour
général) : `PUT <module>/custom-values/{ETHICS_REVIEW|DRUG|STUDY|CTC_STUDY}/{id}`.
Rôles d'écriture (en plus d'`ADMIN_TENANT`/`SUPER_ADMIN`) et gardes d'état : `ETHICS_REVIEW` (`ethics_reviews`) CE_SECRETARY,
CE_COORDINATOR, écriture seulement si `decision=PENDING|MORE_INFO_REQUESTED` (décision finale APPROVED/REJECTED/WITHDRAWN = verrouillé) ;
`DRUG` (`pharmacy_drugs`) PHARMACIST, sans garde ; `STUDY` (`clinical_studies`) CTC_PM, CTC_CRA, écriture seulement si
`current_status` n'est ni CLOSED ni WITHDRAWN ; `CTC_STUDY` (`ctc_sponsor_studies`) CTC_MANAGER, sans garde. Chaque service a sa propre table `field_definitions` : un champ défini dans un service n'existe pas dans un autre.

## Principe

- Une **définition de champ** par tenant et par type d'objet (`field_definitions`, une table par service).
- Les **valeurs** des champs ajoutés sont stockées dans la colonne JSONB `custom_fields` de l'objet (index GIN).
- Les **champs système** (titre, promoteur… = colonnes natives) sont créés automatiquement par tenant à la première
  lecture. Non supprimables, type/obligatoire figés ; on règle seulement libellé, aide et ordre. Leur valeur reste dans la
  colonne native (pas dans `custom_fields`).
- « Supprimer » un champ le **désactive** : plus lu ni écrit, valeurs conservées, clé non réutilisable.
- `version` de la définition incrémentée à chaque modification.

Types : `TEXT`, `LONG_TEXT`, `NUMBER`, `DATE`, `BOOLEAN`, `SELECT`, `MULTI_SELECT`. Contraintes : longueur min/max,
bornes numériques, expression régulière (≤ 200 car., texte), choix (≤ 100, distincts).

## API (study-service)

Base : `/api/v1/studies/field-definitions` (propriété `clinitrak.fields.base-path`).

| Méthode | Chemin | Accès | Effet |
|---|---|---|---|
| GET | `?objectType=STUDY` | authentifié | liste ; un non-admin ne voit que les champs actifs qu'il peut lire |
| POST | `` | SUPER_ADMIN, ADMIN_TENANT | crée un champ (201) ; 409 si la clé existe (même désactivée) |
| PUT | `/{id}` | SUPER_ADMIN, ADMIN_TENANT | modifie (clé et type immuables) |
| DELETE | `/{id}` | SUPER_ADMIN, ADMIN_TENANT | désactive (204) ; 409 pour un champ système |

Corps de création : `objectType, fieldKey (^[a-z][a-z0-9_]{1,49}$), label, helpText, type, required, choices, rules
{minLength,maxLength,min,max,pattern}, displayOrder, readRoles[], writeRoles[], sensitive`.

Sur les objets : `POST/PUT /api/v1/studies` acceptent `customFields: { "<clé>": valeur }`; la réponse renvoie
`customFields` filtré. À la mise à jour, `customFields` absent = valeurs conservées ; une clé à `null` supprime la valeur.
Erreurs : 400 ProblemDetail listant les champs en cause **sans écho des valeurs**.

## Droits et RGPD

- `readRoles` / `writeRoles` : vide = tous ; `ROLE_SUPER_ADMIN` n'est jamais restreint. Un champ illisible n'apparaît pas
  dans les réponses et reste intact quand un autre utilisateur modifie l'objet.
- `sensitive` : honoré pour la lecture et l'écriture. Un champ sensible n'est lu/écrit que par `ROLE_ADMIN_TENANT`,
  `ROLE_SUPER_ADMIN` ou un rôle listé explicitement dans `readRoles`/`writeRoles` (une liste vide ne veut plus dire « tous »).
  Il est absent des réponses, de la recherche et de `valuesFor` pour les autres, et aucune valeur n'est journalisée.
  Restent à traiter hors bibliothèque : le journal d'audit des services et les exports Excel (non branchés ; billing : fait).

## Recherche et export (API générique `custom-values`)

- `GET <values-path>/{objectType}/search?key=<clé>&value=<v>&page=0&size=50` : renvoie `{ids, page, size, hasMore}`
  (taille plafonnée à 100). Objets du tenant courant, non supprimés, dont `custom_fields ->> key` égale `value`
  (comparaison textuelle exacte : `true`, `12.5`, `2026-03-01`). `key` doit être un champ actif lisible par l'appelant,
  sinon 404 ; la clé et la valeur sont des paramètres liés, jamais concaténées au SQL.
- Export : `CustomValuesService.valuesFor(objectType, Collection<UUID> ids)` renvoie `Map<UUID, Map<String,Object>>`
  filtrée par les rôles de lecture de l'appelant (max 5000 ids). Usage : un seul appel par export avec les ids des lignes,
  puis une colonne par `customFields.definitions(type)` lisible ; ne pas l'appeler ligne par ligne. Branché : les **profils d'export comptable de billing**
  (colonnes `custom:<clé>`, voir `billing-service.md`) ; envois sortants (webhook/planifiés) sans champ `sensitive`. Inventaire des exports Excel/CSV
  (audit phase D) : study, ethics, ctc, pharmacy et document-service n'en exposent **aucun** (pharmacy ne fait que des *imports* CSV/XLSX du
  catalogue et des stocks ; les PDF/courriers ne portent pas de champs configurables). Il n'y a donc rien à brancher ; le premier export
  Excel ajouté devra suivre le modèle billing (`InvoiceCustomColumns` : un `valuesFor` par tranche de 5000 ids, champs actifs, non système et
  lisibles, ordre `displayOrder`, listes jointes par `; `, formules neutralisées).

## Brancher un nouvel objet (ethics, pharmacy, ctc…)

1. Dépendance `be.clinitrak:custom-fields` dans le pom du service.
2. Migration : table `field_definitions` (copie de `custom-fields/src/main/resources/db/fields/field_definitions.sql`) et
   `ALTER TABLE <objet> ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb`.
3. Entité : `@JdbcTypeCode(SqlTypes.JSON) Map<String,Object> customFields`.
4. Configuration : un bean `FieldTenantResolver`, un bean `FieldDefinitionService.SystemField` par champ natif,
   `clinitrak.fields.base-path` et `clinitrak.fields.object-types`.
5. Service métier : `customFields.write(TYPE, existant, soumis)` avant sauvegarde, `customFields.read(TYPE, stocké)` pour la réponse.

## Limites connues / non vérifié

- Migration et mapping JSONB jamais exécutés sur PostgreSQL (pas de Docker) ; tests unitaires seulement
  (validation, définitions, service d'étude).
- Recherche par égalité exacte seulement (pas de tri, de plage ni de recherche partielle) ; pas de versionnage des *valeurs*. SQL de recherche jamais exécuté sur PostgreSQL.
- Frontend : composant générique et administration livrés (voir ci-dessous) ; branchés sur le formulaire et la fiche d'étude et sur la création d'un avis CE. **Pas de formulaire existant** pour créer un médicament ni un dossier CTC (les modèles acceptent `customFields`, mais aucun écran ne les saisit), et pas d'écran de mise à jour de l'avis CE (le backend l'autorise désormais via `custom-values`, écran à faire).
- Le chemin des définitions dépend du module vendu : `/api/v1/studies/**` est protégé par CTC.

## Option payante `CUSTOM_FIELDS`

Module vendable autonome du catalogue (auth V5). La **modification des définitions** (POST/PUT/DELETE sur les quatre
`…/field-definitions`) exige `CUSTOM_FIELDS` dans la claim `modules` (règles gateway `writeOnly: true`). Sans lui :
- la lecture des définitions reste réglée par le module de l'objet (CTC, ETHICS, PHARMACY) ;
- les champs système et les valeurs déjà saisies restent lus et écrits (pas de perte de données au désabonnement) ;
- aucun champ nouveau ne peut être créé, ni modifié ou désactivé.
Le contrôle est fait par la gateway : un appel direct à un service interne ne le contourne pas parce que les services
ne sont pas exposés, mais les services eux-mêmes ne revérifient pas l'option.

## Frontend transposable (registre)

Tout est piloté par un **registre** : ni l'écran d'administration ni le composant de saisie ne connaissent les modules.

1. **Déclarer** le type d'objet dans un fichier du module, ex. `features/studies/studies.custom-objects.ts` :
   `{ objectType: 'STUDY', title: 'Études cliniques', module: ModuleCode.CTC, definitionsPath: '/v1/studies/field-definitions' }`,
   puis l'ajouter à `provideCustomObjectTypes(...)` dans `app.config.ts`. L'objet apparaît seul dans **Administration → Personnalisation → Champs configurables**
   (visible si le module vendable est actif).
2. **Saisir** : `<app-dynamic-fields objectType="STUDY" [(values)]="customFields" (validChange)="valid.set($event)" />` à placer dans le formulaire
   (hors d'un `<form [formGroup]>` n'est pas nécessaire : les champs sont autonomes). Inclure `customFields` dans la requête de création/mise à jour.
3. **Afficher** : `<app-dynamic-fields objectType="STUDY" [values]="obj.customFields" [readonly]="true" />`.
4. Côté serveur : recette « Brancher un nouvel objet » ci-dessus. La **gateway** protège déjà tout `/api/v1/<module>/field-definitions/**` (écriture = option `CUSTOM_FIELDS`) sans nouvelle règle.

Comportement : seuls les champs **ajoutés et actifs** sont affichés (les champs natifs gardent leur place dans le formulaire) ; la validation (obligatoire, longueurs, bornes, format, choix)
reprend celle du serveur pour guider la saisie, **le serveur fait foi** ; un champ dont l'utilisateur n'a pas le droit d'écriture s'affiche en lecture seule ; une erreur de
chargement n'empêche pas d'enregistrer l'objet. L'administration est en lecture seule sans l'option `CUSTOM_FIELDS` ou sans rôle administrateur ; le marquage « sensible » n'y est pas proposé
(non pris en compte par les exports et l'audit) et une valeur existante est conservée.

## API générique de valeurs (`custom-values`) — brancher un objet sans code

Pour un objet qui n'a pas d'écran/DTO propre, il suffit de **déclarer** l'objet (aucune classe Java) :

1. Migration : `ALTER TABLE <table> ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;` + index GIN (et la table `field_definitions` si le service n'en a pas encore).
2. `application.yml` du service :

```yaml
clinitrak:
  fields:
    base-path: /api/v1/billing/field-definitions
    object-types: INVOICE
    values-path: /api/v1/billing/custom-values
    tables:      { INVOICE: invoices }
    write-roles: { INVOICE: "ROLE_CTC_COFI,ROLE_CTC_PM" }   # en plus d'ADMIN_TENANT et SUPER_ADMIN
    write-guards: { INVOICE: "status=DRAFT" }              # écriture seulement si colonne = valeur(s)
```

3. Service sans `custom-fields` : dépendance Maven + un `FieldTenantResolver` (voir `billing.config.CustomFieldsConfig`).
4. Frontend : une ligne dans `<module>.custom-objects.ts` avec `valuesPath`, puis `<app-custom-values-panel objectType="INVOICE" [objectId]="id" [editable]="…" />` dans l'écran de détail.

Endpoints : `GET /api/v1/<module>/custom-values/{objectType}/{id}` ; `PUT` avec `{ "customFields": { clé: valeur|null } }`. Le tenant est toujours celui du JWT (autre tenant, supprimé ou inconnu = 404), le nom de table vient de la configuration (validé au démarrage, jamais de la requête), la garde d'état refuse l'écriture (409) et l'UPDATE est conditionné à la garde, `updated_at` et le verrou de version sont incrémentés pour qu'une sauvegarde JPA obsolète échoue au lieu d'écraser. L'écriture exige l'option `CUSTOM_FIELDS` (passerelle).

Objets branchés (API générique) : **objets principaux** avis CE (`ETHICS_REVIEW`), médicament (`DRUG`), étude (`STUDY`), dossier CTC (`CTC_STUDY`) ; facture (`INVOICE`, brouillon seulement), CTC (contrat, demande Trial Desk, visite de monitoring, événement qualité, demande de statistiques), pharmacie (dispensation, stock), éthique (réunion, rapport annuel, courrier, membre du comité), étude (contact, soumission), document. **Écran de saisie livré pour la facture seulement** ; les autres objets ont l'API, les définitions (administration) et le composant prêt à poser. Volontairement non branchés : patients (données de santé), levée d'aveugle, séquences, historiques.

Tests de configuration : `CustomValuesConfigTest` dans ethics, pharmacy, study et ctc lit le vrai `application.yml` et construit
`CustomValuesService` sans base. Les noms de colonnes (`decision`, `current_status`, `version`, `deleted`, `tenant_id`) ont été vérifiés
sur les migrations ; le SQL généré n'a jamais été exécuté sur PostgreSQL. Deux écrivains sur un même objet : le PUT générique incrémente
`version`, donc une sauvegarde JPA concurrente obsolète échoue (verrou optimiste) au lieu d'écraser.
