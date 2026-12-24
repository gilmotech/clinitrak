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
`ROLE_CTC_MANAGER`). Éthique et pharmacie : valeurs écrites **à la création seulement** (pas d'endpoint de mise à jour
général). Chaque service a sa propre table `field_definitions` : un champ défini dans un service n'existe pas dans un autre.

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
- `sensitive` : drapeau déclaratif (donnée personnelle sensible). **Non exploité en v1** : export et journal d'audit ne
  l'honorent pas encore ; à traiter avant d'accepter des données de santé nominatives dans des champs libres.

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
- Pas de recherche/tri sur les champs configurables, pas de versionnage des *valeurs*, pas de formulaires dynamiques
  côté frontend (contrat ci-dessus ; à faire dans le chantier 4).
- Le chemin des définitions dépend du module vendu : `/api/v1/studies/**` est protégé par CTC.

## Option payante `CUSTOM_FIELDS`

Module vendable autonome du catalogue (auth V5). La **modification des définitions** (POST/PUT/DELETE sur les quatre
`…/field-definitions`) exige `CUSTOM_FIELDS` dans la claim `modules` (règles gateway `writeOnly: true`). Sans lui :
- la lecture des définitions reste réglée par le module de l'objet (CTC, ETHICS, PHARMACY) ;
- les champs système et les valeurs déjà saisies restent lus et écrits (pas de perte de données au désabonnement) ;
- aucun champ nouveau ne peut être créé, ni modifié ou désactivé.
Le contrôle est fait par la gateway : un appel direct à un service interne ne le contourne pas parce que les services
ne sont pas exposés, mais les services eux-mêmes ne revérifient pas l'option.
