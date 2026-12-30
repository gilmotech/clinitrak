# Plan global — champs ajustables sur tous les modules (v2)

Statut (mis à jour au fil de l'avancement, dernière mise à jour : 2026-12-25) : **tout ce qui est faisable sans base de données et sans nouvelle décision est livré.** Les décisions D1 à D9 sont validées (§1 quater). **Rien n'a tourné sur PostgreSQL** (aucun Docker disponible) : migrations, SQL JSONB et tests d'intégration (écrits, désactivés sans Docker) restent à exécuter avant toute mise en service.

## 0. État d'avancement

| Phase | Contenu | État |
|---|---|---|
| A | Registre, `app-dynamic-fields`, administration des champs (dont drapeaux « sensible » et « imprimable »), hub « Personnalisation », règle gateway générique | Livré |
| A | Création/édition du médicament et du dossier CTC ; migrations livrées par la bibliothèque | Livré (médicament : pas d'édition des champs natifs, pas de `PUT` backend) |
| B | Valeurs modifiables après création par l'API `custom-values` (avis CE, médicament, étude, dossier CTC) ; `sensitive` honoré | Livré, SQL non exécuté |
| C | Facture, contrats, dispensations, stock, réunions, rapports annuels, courriers, membres du comité (écran créé), Trial Desk, visites, qualité, statistiques, contacts et soumissions d'étude, documents, demandes d'échange (personnel + portail externe) | Livré (API + saisie). Demandes d'échange : pas d'écran du personnel pour les traiter |
| D | Recherche par champ (API) ; filtre serveur dans la liste des études ; filtre dans la liste des documents (page chargée) ; colonnes `custom:<clé>` des profils d'export de facture (API + écran) ; exports Excel études, avis CE, dossiers CTC avec colonnes de champs (API + boutons) | Livré |
| D | PDF de facture : bloc « Informations complémentaires » (champs « imprimables ») | Livré ; validation comptable non faite ; e-mails : aucun e-mail ne concerne une seule facture, rien ajouté |
| E | Test de conformité réutilisable (7 services), tests PostgreSQL Testcontainers (billing, study ; jamais exécutés), revue sécurité, limites de taille, checklist, procédure de désabonnement | Livré hors exécution sur base |
| Hors périmètre | Administration (utilisateurs, tenants) | Exclu (D1) |

**À faire quand Docker est disponible** : `mvn test -pl billing-service,study-service -am -Dtest='*JdbcStoresIntegrationTest' -Dsurefire.failIfNoSpecifiedTests=false`, puis démarrage réel de chaque service (migrations Liquibase) et recette de bout en bout.

## 1. Point de départ réel

**Existe (backend uniquement)** — bibliothèque `custom-fields` (voir `docs/api/custom-fields.md`) : définitions par tenant, 7 types, règles de validation, droits de lecture/écriture par rôle, valeurs en JSONB, option vendable `CUSTOM_FIELDS`. Branchée sur 4 objets :

| Objet | Service | Valeurs modifiables après création ? |
|---|---|---|
| `STUDY` (étude) | study-service | oui |
| `ETHICS_REVIEW` (avis CE) | ethics-service | **non** (création seule) |
| `DRUG` (médicament) | pharmacy-service | **non** (création seule) |
| `CTC_STUDY` (dossier CTC) | ctc-service | oui |

**N'existe pas** :
- **Aucun écran** : ni pour définir un champ, ni pour le saisir ou l'afficher dans les formulaires et fiches (à ce jour un champ configuré n'est visible que par l'API). C'est le plus gros manque.
- Objets non couverts : factures, lignes, contrats financiers, plans de facturation, documents, dispensations, réunions et rapports annuels du CE, demandes d'échange, utilisateurs/tenants (admin).
- `sensitive` n'est pas honoré (export, audit). Pas de recherche/tri/filtre sur ces champs. Pas dans les exports Excel, les profils d'export comptable, les PDF, les e-mails.
- Une table de définitions **par service** : pas de vue unique des champs d'un tenant.
- Migrations et mapping JSONB jamais exécutés sur PostgreSQL.

**Lien avec les libellés (déjà livrés)** : le renommage des textes fixes (`LabelService`) est séparé des champs ajoutables (définis par l'établissement). Les champs *système* d'`custom-fields` ont leur propre libellé réglable : il faut éviter deux endroits pour renommer la même chose (voir décision D3).

## 1 bis. Exigence : transposable à tous les modules (y compris futurs)

Brancher un nouvel objet ne doit demander **qu'une déclaration + une recette fixe**, jamais du code spécifique dans le moteur.

**Frontend**
- **Registre d'objets personnalisables** (`CUSTOM_OBJECT_TYPES`, jeton multi-fournisseurs) : chaque module déclare ses types d'objet (`objectType`, module vendable, titre, chemin des définitions). L'écran d'administration et les composants se construisent **depuis le registre** : ajouter un module = ajouter une ligne, sans toucher aux écrans génériques.
- **Composant unique `app-dynamic-fields`** (`objectType`, valeurs, mode saisie/lecture) utilisable dans n'importe quel formulaire ou fiche en une balise.
- **Service d'API unique** paramétré par le chemin du registre.
- Même principe que les libellés : chaque module apporte son dictionnaire/ses déclarations dans un fichier à lui.

**Backend**
- Recette de branchement unique (`docs/api/custom-fields.md`), à réduire encore : migration livrée **par la bibliothèque** (plus de copie de SQL), propriété `clinitrak.fields.object-types`, mapped-superclass de l'entité, aide de mapping des DTO.
- **Règle de gateway générique** `/api/v1/*/field-definitions/**` (option `CUSTOM_FIELDS`) au lieu d'une ligne par service.
- **Test de conformité réutilisable** : un test abstrait que chaque service exécute pour prouver son branchement (définitions, écriture, lecture filtrée par rôle, valeurs conservées à la mise à jour, aucun écho de valeur dans les erreurs).

**Définition de « terminé » pour un module** (checklist reprise dans la doc) : déclaration frontend dans le registre ; entité + migration ; DTO de création **et de mise à jour** ; règle gateway générique couvre le chemin ; test de conformité vert ; composant placé dans les formulaires et fiches ; colonnes de liste/filtre/export branchées si pertinent.

**Décisions d'architecture**
- Les définitions restent **par service** (simple, déjà livré). L'unification se fait **dans le frontend** par le registre. Une table centrale unique (auth-service) est possible plus tard mais demande une migration des définitions : à ne faire que si la configuration multi-services devient pénible (D9).

## 1 ter. Décisions confirmées par le métier

- **Stockage = JSON** (colonne `custom_fields` JSONB) en SaaS **et** en installation sur le serveur d'un hôpital : un seul code, aucune modification de structure à chaud, aucun droit de modification de structure pour l'application.
- **Pas de lecture directe de la base** par les hôpitaux : ils passent par l'application et les exports. Conséquences : **pas de vues SQL de reporting** à générer ; la valeur des champs configurables passe par les **exports** (Excel des études/avis, profils d'export comptable) et par la **recherche/filtre dans l'application** — ils montent en priorité dans la phase D. Un index n'est créé que sur les rares champs filtrés souvent (migration contrôlée).
- Un champ devenu indispensable à tous les établissements est promu en colonne native par une migration normale.

## 1 quater. Décisions validées (2026-12-25) — réponses aux questions D1 à D9

- **D1** : le périmètre s'étend aux **demandes d'échange** (portail externe) ; l'administration (utilisateurs, tenants) reste exclue.
- **D2** : la création de champs reste réservée à l'option `CUSTOM_FIELDS` (proposition par défaut maintenue).
- **D3** : hub unique « Personnalisation » ; libellés fixes via `LabelService`, champs ajoutés via `custom-fields` (proposition par défaut maintenue).
- **D4** : **la comptabilité peut corriger les champs d'une facture après émission** (plus de garde d'état sur `INVOICE`) ; un champ obligatoire ajouté après coup reste non rétroactif. *Fait.*
- **D5** : les champs configurables peuvent figurer sur le **PDF de facture et dans les e-mails** (par champ, option « imprimable » à ajouter ; jamais pour un champ sensible). La validation comptable des mentions reste à faire.
- **D6** : un champ configurable peut être colonne d'un profil d'export comptable. *Fait.*
- **D7** : un administrateur peut marquer un champ comme **sensible** librement (le drapeau est honoré).
- **D8** : le portail d'échange devient personnalisable aussi en v2 (champs visibles et saisissables par des externes quand l'administrateur le décide).
- **D9** : définitions **par service**, unification côté frontend.
- Autres : exports Excel des études, avis et dossiers CTC **à créer** avec champs personnalisés en colonnes ; filtre par champ sur **toute** la liste des études (critère de recherche côté serveur) ; la bibliothèque `custom-fields` **livre ses migrations** ; boutons d'écriture des membres du comité masqués au secrétariat ; **pas d'exception** pour les champs sensibles dans les envois automatiques d'export.

## 2. Principes (proposés)

1. **Un seul moteur** : `custom-fields` partout ; pas de mécanisme parallèle.
2. **Écran générique avant tout nouvel objet** : un composant « champs dynamiques » (saisie + affichage) et un écran d'administration des définitions, réutilisés par tous les modules.
3. **Brancher un objet = recette fixe** (déjà documentée) + endpoint de mise à jour si absent + composant dans les écrans concernés.
4. **Jamais de perte de données** : désactiver un champ ne supprime pas ses valeurs (déjà le cas). Désabonnement à l'option : lecture conservée.
5. **Documents financiers figés** : sur une facture émise/payée/annulée, les valeurs ne se modifient plus ; un champ obligatoire ajouté après coup ne s'applique pas aux documents existants.
6. **Rien de légal sans validation** : un champ ne figure sur le PDF d'une facture ou dans un e-mail que sur décision explicite et validation comptable.
7. **Données de santé** : tant que `sensitive` n'est pas honoré, interdire dans l'écran d'administration de marquer un champ comme contenant des données de santé nominatives (avertissement), ou ne pas proposer le champ à l'export.

## 3. Phases

### Phase 0 — Décisions (bloquant) : voir §5

### Phase A — Fondation frontend (la plus utile, aucun nouveau backend)
- `CustomFieldsApiService` (définitions par type d'objet et par chemin de service), modèles TypeScript.
- Composant `app-dynamic-fields` : formulaire généré depuis les définitions (7 types, obligatoire, règles, aide, choix, restriction par rôle), et mode lecture seule pour les fiches.
- Écran d'administration « Champs » : lister, créer, modifier (libellé, aide, ordre, règles, rôles), désactiver ; visible avec l'option `CUSTOM_FIELDS`.
- Branchement sur les 4 objets existants (formulaire + fiche d'étude, avis CE, médicament, dossier CTC).
- Hub unique « Personnalisation » : onglets *Libellés* (existant) et *Champs*.
- Tests Angular (génération du formulaire par type, validation, droits).

### Phase B — Compléter les 4 objets existants (backend)
- Endpoints de mise à jour des valeurs pour avis CE et médicament (aujourd'hui création seule), avec droits.
- Honorer `sensitive` : exclu des exports et masqué sauf rôle autorisé ; journal d'audit sans valeur.
- Tests d'intégration Testcontainers des migrations JSONB (à exécuter quand Docker est disponible).

### Phase C — Nouveaux objets, par ordre de valeur (un lot = backend + écrans + tests)
1. **Facturation** : facture et contrat financier (+ plan de facturation) — figés après émission (principe 5).
2. **Pharmacie** : dispensation, réception de stock.
3. **Éthique** : réunion, rapport annuel, correspondance.
4. **Documents** : métadonnées d'un document.
5. **Échange** (demandes externes) : à part, car portail externe (droits et exposition aux externes à définir).
6. **Admin** : utilisateur, tenant — à décider (sensible).

### Phase D — Transverses
- Recherche, tri et filtre sur les champs configurables (index GIN déjà en place) ; colonnes ajoutables dans les listes.
- Exports : Excel des études/avis, **profils d'export comptable** (champs configurables comme colonnes), à la demande.
- PDF et e-mails : variables optionnelles, uniquement sur décision (principe 6).
- Notifications/templates : disponibles comme variables.

### Phase E — Durcissement
- Tests d'intégration complets, jeu de données de démonstration, documentation d'administration, procédure de désabonnement, revue sécurité (droits par rôle, XSS sur libellés/aides, tailles).

## 4. Ordre recommandé et taille

| Lot | Contenu | Taille indicative |
|---|---|---|
| A | Fondation frontend + 4 objets | 1 session longue (la plus visible pour l'utilisateur) |
| B | Mise à jour avis/médicament, `sensitive` | 1 session |
| C1 | Facturation (facture, contrat) | 1 session |
| C2–C4 | Pharmacie, éthique, documents | 1 session chacun |
| D | Recherche/exports/PDF | 1 à 2 sessions |
| E | Durcissement | 1 session, dès que Docker est disponible |

Recommandation : **A d'abord** (sans elle, rien n'est utilisable), puis B, puis C1 (facturation, déjà bien avancée), le reste selon vos priorités.

## 5. Décisions à prendre (proposition entre parenthèses)

- **D1 — Périmètre v2** : tous les objets de la liste C, ou seulement 1 à 3 ? (1 à 4 d'abord ; échange et admin plus tard)
- **D2 — Option vendable** : la création de champs reste-t-elle réservée à l'option `CUSTOM_FIELDS` ? (oui, comme aujourd'hui)
- **D3 — Où renomme-t-on ?** : un seul hub « Personnalisation » (Libellés + Champs) ? Les champs système gardent leur libellé dans `custom-fields` ou passent par `LabelService` ? (hub unique ; libellés fixes par `LabelService`, champs ajoutés par `custom-fields`)
- **D4 — Documents financiers** : valeurs figées après émission et champ obligatoire non rétroactif ? (oui)
- **D5 — PDF facture / e-mails** : jamais pour l'instant ? (oui, jusqu'à validation comptable)
- **D6 — Export comptable** : un champ configurable peut devenir une colonne d'un profil d'export ? (oui, phase D)
- **D7 — Données de santé** : interdire `sensitive` tant qu'il n'est pas honoré, ou le laisser à l'appréciation de l'administrateur ? (avertissement bloquant jusqu'à la phase B)
- **D9 — Définitions centralisées ?** : rester sur une table par service avec unification côté frontend (oui), ou centraliser dans l'auth-service ? (rester par service)
- **D8 — Portail externe (échange)** : des champs ajustables visibles par des externes ? (non en v2)

## 6. Risques

- Migrations JSONB non exécutées : un défaut éventuel apparaîtra au premier démarrage réel.
- Tables de définitions par service : un tenant doit configurer ses champs dans chaque service (l'écran d'administration masque cette complexité côté interface, mais pas côté données).
- Écrans déjà longs (fiche d'étude ≈ 1000 lignes) : l'intégration doit rester modulaire.
- Performance : filtres sur JSONB à surveiller au-delà de quelques dizaines de milliers de lignes.
