# Champs configurables (chantier 5)

Bibliothèque partagée `custom-fields` (module Maven, auto-configuration Spring) embarquée par chaque service qui porte
des objets personnalisables. **Branchée sur :**

| Type d'objet | Service | Entité | Chemin des définitions |
|---|---|---|---|
| `STUDY` | study-service | `ClinicalStudy` | `/api/v1/studies/field-definitions` |
| `ETHICS_REVIEW` | ethics-service | `EthicsReview` | `/api/v1/ethics/field-definitions` |
| `DRUG` | pharmacy-service | `InvestigationalDrug` | `/api/v1/pharmacy/field-definitions` |
| `CTC_STUDY` | ctc-service | `SponsorCUSLStudy` | `/api/v1/ctc/field-definitions` |
| `EXCHANGE_REQUEST` | exchange-service | `ExchangeRequest` | `/api/v1/exchange/field-definitions` (voir « Portail d'échange » ci-dessous) |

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
{minLength,maxLength,min,max,pattern}, displayOrder, readRoles[], writeRoles[], sensitive, printable`. `printable` (défaut `false`, décision D5) : le champ peut figurer sur le PDF de facture et dans les e-mails ; **400** si `sensitive` et `printable` sont vrais ensemble. Colonne `printable BOOLEAN NOT NULL DEFAULT FALSE`, renvoyée dans la vue.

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
  (audit phase D) : ethics, ctc, pharmacy et document-service n'en exposent **aucun** (study : voir ci-dessous) (pharmacy ne fait que des *imports* CSV/XLSX du
  catalogue et des stocks ; les PDF/courriers ne portent pas de champs configurables). Il n'y a donc rien à brancher ; le premier export
  Excel ajouté devra suivre le modèle billing (`InvoiceCustomColumns` : un `valuesFor` par tranche de 5000 ids, champs actifs, non système et
  lisibles, ordre `displayOrder`, listes jointes par `; `, formules neutralisées).

**Études (study-service)** : `GET /api/v1/studies/export` produit un vrai .xlsx (Apache POI 5.2.5, comme pharmacy) : colonnes natives puis une colonne par champ actif,
non système et lisible (modèle `InvoiceCustomColumns`), un `valuesFor` par tranche de 5000, plafond 10 000 lignes. Le **filtre par champ** `customKey`/`customValue`
s'applique à la liste `GET /api/v1/studies` et à l'export : ids résolus par `CustomValuesService.search` (pages de 100, plafond 5000 ids, 400 au-delà) puis `id IN (...)`.
Détail : `study-service.md`. SQL de recherche non exécuté sur PostgreSQL.

## Brancher un nouvel objet (ethics, pharmacy, ctc…)

1. Dépendance `be.clinitrak:custom-fields` dans le pom du service.
2. Migration : la bibliothèque **livre** le DDL de `field_definitions` (colonne `printable` comprise) dans
   `custom-fields/src/main/resources/db/changelog/custom-fields/field_definitions.sql` (formatted SQL, `IF NOT EXISTS`, idempotent).
   Dans le master Liquibase du service : `<include file="classpath:db/changelog/custom-fields/field_definitions.sql" relativeToChangelogFile="false"/>`
   puis une migration propre au service : `ALTER TABLE <objet> ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;`
   + `CREATE INDEX IF NOT EXISTS idx_<objet>_custom_fields ON <objet> USING GIN (custom_fields);`. Ne jamais éditer un changeset de la
   bibliothèque une fois publié : en ajouter un à la suite. Services déjà branchés (study, ctc, pharmacy, ethics, billing, document,
   exchange) : l'include remplace l'ancienne copie du DDL (ces migrations n'avaient jamais été fusionnées sur `main` ni déployées ;
   une base de développement déjà migrée avec l'ancien contenu doit être recréée, le checksum des anciens fichiers ayant changé).
   Le test de conformité vérifie que le master du service inclut ce changelog.
3. Entité : `@JdbcTypeCode(SqlTypes.JSON) Map<String,Object> customFields`.
4. Configuration : un bean `FieldTenantResolver`, un bean `FieldDefinitionService.SystemField` par champ natif,
   `clinitrak.fields.base-path` et `clinitrak.fields.object-types`.
5. Service métier : `customFields.write(TYPE, existant, soumis)` avant sauvegarde, `customFields.read(TYPE, stocké)` pour la réponse.

## Exports Excel branchés (ethics, ctc)

- `GET /api/v1/ethics/reviews/export` (objectType `ETHICS_REVIEW`) et `GET /api/v1/ctc/sponsor-studies/export` (objectType `CTC_STUDY`) : vrais classeurs .xlsx (Apache POI 5.2.5, `SXSSFWorkbook`), colonnes natives puis une colonne par champ actif, non système, lisible par l'appelant, selon le modèle billing (un `valuesFor` par tranche de 5000, formules neutralisées, listes jointes par `; `). Plafond 10 000 lignes (400 au-delà). Construction du classeur : `EthicsReviewWorkbook` et `SponsorStudyWorkbook` ; orchestration : `EthicsReviewExportService` et `SponsorStudyExportService`. Voir `ethics-service.md` et `ctc-service.md`. L'export des études (study-service) est traité à part.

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
chargement n'empêche pas d'enregistrer l'objet. L'administration est en lecture seule sans l'option `CUSTOM_FIELDS` ou sans rôle administrateur ; le marquage « sensible » est proposé et honoré (lecture, écriture,
listes, envois automatiques d'export) ; le drapeau « imprimable » (PDF et e-mails) est proposé pour les types qui l'utilisent (facture), jamais avec « sensible ».

## Champs imprimables (PDF, e-mails)

`CustomValuesService.printableFields(objectType, id)` (ou `CustomFields.printable(objectType, valeursStockées)` quand l'objet est déjà chargé) renvoie `List<PrintableField(label, value)>` pour **un** objet : champs actifs, non système, `printable`, jamais `sensitive`, lisibles par l'utilisateur courant (sans utilisateur authentifié, seuls les champs sans restriction de lecture), renseignés, dans l'ordre d'affichage. Valeur formatée en texte : booléen `Oui`/`Non`, liste jointe par `, `, nombre sans notation scientifique ni zéros inutiles, date (type `DATE`) au format `jj/MM/aaaa` (valeur non reconnue : texte tel quel). Objet d'un autre tenant : 404. Branché sur le PDF de facture (bloc « Informations complémentaires », voir `billing-service.md`) ; aucun e-mail n'est branché (aucun e-mail ne concerne une seule facture). La validation comptable reste à faire (§D5).

## API générique de valeurs (`custom-values`) — brancher un objet sans code

Pour un objet qui n'a pas d'écran/DTO propre, il suffit de **déclarer** l'objet (aucune classe Java) :

1. Migration : `ALTER TABLE <table> ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;` + index GIN (la table `field_definitions` vient de l'include du changelog de la bibliothèque, voir « Brancher un nouvel objet »).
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


## Portail d'échange (`EXCHANGE_REQUEST`, exposition à des externes)

Premier objet visible/saisissable par des **utilisateurs externes** (décisions D1/D8). Le JWT externe est distinct (ADR-002, rôles `ROLE_EXTERNAL_COMPANY|INVESTIGATOR|CE_REQUESTOR`, pas de tenant dans le jeton) ; la sémantique de la bibliothèque (« liste vide = tous ») n'y est donc **pas** reprise :
- un externe ne lit/écrit que les champs dont `readRoles`/`writeRoles` contiennent explicitement son rôle externe (défaut : invisibles), jamais `sensitive`, uniquement sur ses propres demandes ;
- l'API générique (`field-definitions`, `custom-values`) est réservée aux rôles internes ; les externes passent par `/api/v1/exchange/requests/custom-field-definitions` et `/api/v1/exchange/requests/{id}/custom-values` (contrôleur dédié `ExchangeRequestFieldsController`, logique dans `ExchangeRequestFields`, qui réutilise `FieldValidator` avec les seules définitions ouvertes au rôle) ;
- détail complet, limites (rattachement des tenants) : `docs/api/exchange-service.md`.
Un administrateur qui ouvre un champ aux externes doit aussi lister les rôles internes concernés.

## Test de conformité réutilisable

`custom-fields` publie un **jar de tests** (`type test-jar`) contenant `be.clinitrak.fields.conformance.CustomFieldsConformanceTest`
(classe abstraite, sans base ni contexte Spring : elle lit le vrai `application.yml` du service et construit la vraie chaîne
`CustomValuesService` sur des stockages en mémoire). Elle prouve : déclaration de l'objet, cycle de vie des définitions (désactivation sans perte de
valeur), écriture valide des 7 types, rejet des valeurs invalides **sans écho de la valeur** dans le message, champ inconnu/non modifiable
refusé, lecture filtrée par rôle, valeurs conservées quand un autre rôle met à jour, champ `sensitive` masqué (lecture, écriture, recherche, export),
garde d'état (409), champs imprimables (jamais sensibles), master Liquibase incluant le changelog de la bibliothèque, verrou de version incrémenté seulement par une écriture réussie, isolation par tenant, objet supprimé introuvable, limites de taille.

Brancher le test dans un service (2 fichiers) :

```xml
<!-- pom.xml du service, à côté de la dépendance custom-fields -->
<dependency>
    <groupId>be.clinitrak</groupId>
    <artifactId>custom-fields</artifactId>
    <version>${project.version}</version>
    <type>test-jar</type>
    <scope>test</scope>
</dependency>
```

```java
class InvoiceCustomFieldsConformanceTest extends CustomFieldsConformanceTest {
    protected String objectType() { return "INVOICE"; }
    protected String lockedGuardValue() { return "ISSUED"; }   // null si pas de write-guards pour ce type
}
```

Exécutés : billing (`INVOICE`), ethics (`ETHICS_REVIEW`), pharmacy (`DRUG`), study (`STUDY`), ctc (`CTC_STUDY`), document (`DOCUMENT`), exchange (`EXCHANGE_REQUEST`, API interne seulement).
Commande : `mvn -o test -pl billing-service,ethics-service,pharmacy-service,study-service,ctc-service,document-service -am -Dtest='*CustomFieldsConformanceTest' -Dsurefire.failIfNoSpecifiedTests=false`
(`-am` est nécessaire hors ligne : le test-jar est résolu depuis le reacteur ; sinon `mvn install -pl custom-fields` d'abord).

## Tests d'intégration PostgreSQL (Testcontainers)

`AbstractJdbcStoresIntegrationTest` (même jar de tests) vérifie sur **PostgreSQL 16 avec les vraies migrations Liquibase** du service
`JdbcCustomValuesStore` et `JdbcFieldDefinitionRepository` : colonne `custom_fields` JSONB et index GIN, écriture/lecture JSONB (accents, guillemets, listes),
recherche `->>` avec paramètres liés (tentative d'injection incluse) et pagination, `findMany`, garde d'état dans l'UPDATE, suppression logique
(`deleted` ou `deleted_at`), isolation par tenant, verrou de version incrémenté (`version` ou `version_lock`), aller-retour complet d'une définition,
unicité et contraintes (clé mal formée), chaîne complète service + base. Sous-classes : `BillingJdbcStoresIntegrationTest` (`invoices`, `deleted_at`, `version_lock`, tenant VARCHAR) et
`StudyJdbcStoresIntegrationTest` (`clinical_studies`, `deleted`, `version`, tenant UUID), annotées `@Testcontainers(disabledWithoutDocker = true)` : **ignorées sans Docker,
jamais exécutées à ce jour** (Docker indisponible). À lancer dès que possible : `mvn test -pl billing-service,study-service -am -Dtest='*JdbcStoresIntegrationTest' -Dsurefire.failIfNoSpecifiedTests=false`.

## Limites de taille (durcissement)

| Limite | Valeur | Où |
|---|---|---|
| Clés par écriture (`customFields` soumis) | 100 (400 au-delà) | `FieldValidator.MAX_SUBMITTED_KEYS` |
| Longueur d'une valeur texte | `maxLength` de la règle, jamais plus de 10 000 (TEXT : 255 par défaut) ; une règle `maxLength` > 10 000 est refusée à la création | `FieldValidator.MAX_TEXT_LENGTH` |
| Éléments d'une valeur multiple | 100 | `FieldValidator.MAX_MULTI_VALUES` |
| Champs actifs par tenant et type d'objet (hors champs système) | 100 (409 au-delà, aussi à la réactivation) | `FieldDefinitionService.MAX_ACTIVE_FIELDS` |
| Libellé / aide / choix | 150 / 500 / 100 caractères ; 100 choix | `FieldDefinitionService` |
| Recherche / export | 100 résultats par page / 5000 identifiants | `CustomValuesService` |

Les corps de requête restent plafonnés par la configuration du service et la passerelle (taille maximale HTTP).

## Revue de sécurité (phase E)

- **Journaux** : la bibliothèque `custom-fields` n'écrit aucun log ; les messages d'erreur citent la clé du champ et le motif, jamais la valeur (testé par le test de conformité avec une valeur-témoin).
- **Audit** : le seul `AuditAspect` du dépôt est celui d'`auth-service` ; il n'enregistre que l'action, le résultat, l'utilisateur, le tenant et l'IP, **pas les arguments ni les corps de requête**. Aucun service hôte n'a d'`AuditAspect` ni de filtre de journalisation de corps de requête : les valeurs `customFields` ne sont donc enregistrées nulle part. Les `GlobalExceptionHandler` journalisent `ex.getMessage()` (clé et motif, sans valeur pour `FieldException`). À surveiller : une exception SQL inattendue (500) peut, selon le pilote, citer une valeur ; ne pas activer `logging.level.org.hibernate.orm.jdbc.bind` ni `org.springframework.jdbc.core` en TRACE en production.
- **XSS** : `dynamic-fields`, `custom-fields-admin` et `custom-values-panel` n'utilisent ni `[innerHTML]`, ni `bypassSecurityTrust*`, ni `[href]`/`[src]` construits : libellés, aides, choix et valeurs passent par l'interpolation Angular (échappée). Aucun `[innerHTML]` dans tout `clinitrak-frontend/src`.
- **Expressions régulières** : le motif d'un champ est défini par un administrateur du tenant et évalué côté serveur sur des valeurs ≤ 10 000 caractères ; un motif à backtracking catastrophique pourrait ralentir une requête (risque faible, réservé aux administrateurs, non corrigé). Le champ d'administration teste aussi le motif dans le navigateur de l'administrateur (`new RegExp`).
- **Désabonnement** et droits : voir la procédure ci-dessous ; la passerelle seule applique l'option `CUSTOM_FIELDS` (un service appelé directement ne la revérifie pas, mais les services ne sont pas exposés).

## Checklist « terminé pour un module »

Un objet est branché quand toutes les cases sont cochées :

1. **Frontend** : type d'objet déclaré dans `<module>.custom-objects.ts` (avec `definitionsPath` et `valuesPath`) et ajouté à `provideCustomObjectTypes(...)`.
2. **Backend** : dépendance `custom-fields`, `FieldTenantResolver`, migration (`field_definitions` si le service n'en a pas + colonne `custom_fields` JSONB `NOT NULL DEFAULT '{}'` + index GIN), `clinitrak.fields` dans `application.yml` (`base-path`, `object-types`, `values-path`, `tables`, `write-roles`, `write-guards`).
3. **DTO** de création **et** de mise à jour (ou API `custom-values`) : `customFields` absent = valeurs conservées.
4. **Gateway** : la règle générique `/api/v1/*/field-definitions/**` et `/api/v1/*/custom-values/**` (écriture = option `CUSTOM_FIELDS`) couvre le chemin ; aucune nouvelle règle.
5. **Test de conformité** : sous-classe de `CustomFieldsConformanceTest` dans le service, verte.
6. **Intégration SQL** : si la table a une particularité (suppression logique, verrou, type du tenant), une sous-classe de `AbstractJdbcStoresIntegrationTest` (exécutée quand Docker est disponible).
7. **Écrans** : `<app-dynamic-fields>` (formulaires) ou `<app-custom-values-panel>` (fiches) posé, avec `[editable]` aligné sur les droits et la garde d'état.
8. **Liste/filtre/export** (si pertinent) : colonnes `custom:<clé>` et recherche branchées ; ne jamais exporter un champ `sensitive` vers l'extérieur.
9. **Sécurité** : aucun log ni audit du corps de requête, aucun `[innerHTML]`, le drapeau `sensitive` est proposé dans l'administration et honoré (lecture et écriture limitées aux administrateurs et aux rôles listés, jamais imprimable).
10. **Documentation** : ligne dans le tableau des objets branchés + `CHANGELOG.md`.

## Désabonnement de l'option `CUSTOM_FIELDS`

Quand un tenant n'a plus l'option (retrait du module `CUSTOM_FIELDS` dans `tenant_modules`, claim `modules` du prochain jeton sans `CUSTOM_FIELDS`) :

1. **Lecture conservée** : les définitions restent listées (GET sur `…/field-definitions` selon le module de l'objet) et les valeurs déjà saisies restent lues dans les objets (réponses filtrées par rôle comme avant).
2. **Écriture refusée par la passerelle** : POST/PUT/DELETE sur `…/field-definitions/**` et PUT sur `…/custom-values/**` renvoient 403 ; aucun champ ne peut être créé, modifié, désactivé, et les valeurs des champs ne peuvent plus être modifiées par l'API `custom-values`. (Les écritures via les DTO propres d'un objet, ex. `PUT /api/v1/studies`, restent possibles pour les champs existants : pas de perte de données au désabonnement.)
3. **Aucune valeur n'est supprimée** : ni la colonne `custom_fields`, ni les définitions (actives ou non), ni les clés. La réactivation de l'option rend tout tel quel.
4. **Procédure** : (a) `PUT /api/v1/tenants/{id}/modules/CUSTOM_FIELDS` avec `{"active": false}` (SUPER_ADMIN, voir `modules.md`) ; (b) les utilisateurs obtiennent la nouvelle claim au prochain refresh (≤ 15 min) ; (c) vérifier qu'un POST de définition renvoie 403 et qu'un GET d'objet renvoie encore ses valeurs ; (d) pour une **suppression définitive** demandée par le client (RGPD), c'est une opération manuelle distincte, jamais automatique : `UPDATE <table> SET custom_fields = custom_fields - '<clé>' WHERE tenant_id = '<tenant>'` après sauvegarde et validation du DPO.
