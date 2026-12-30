# Recette — flux de bout en bout (demande d'étude → comité d'éthique → contrat → facturation → pharmacie)

Document de recette **à dérouler à la main** ou **par les scénarios Playwright** du dossier [`e2e/`](../e2e/README.md) sur un environnement démarré
(base, services, frontend). Les routes, rôles et statuts viennent du code ; les scénarios Playwright ont été écrits **sans pouvoir
exécuter l'application** (aucun Docker là où ils ont été écrits) : les libellés exacts des boutons et les messages sont à confirmer
au premier passage réel. Chaque étape dit quoi faire, qui le fait, et ce qu'on doit voir. Les titres des étapes reprennent les
`test.step` des scénarios ; la table de correspondance est en section 3.

## 0. Préparation

| Élément | Valeur |
|---|---|
| Environnement | `scripts/dev/up.sh` (base, Redis, MinIO, MailHog, services, frontend `http://localhost:4200`) puis `scripts/dev/seed.sh` |
| Établissement | le tenant `saintluc` avec les modules **CTC, ETHICS, PHARMACY, BILLING, DOCUMENT, EXCHANGE** et l'option **CUSTOM_FIELDS** (activés par `seed.sh`) |
| Courriels | MailHog `http://localhost:18025` (`MAILHOG_UI_PORT`) (courriels du comité, des brouillons de facture, de vérification du portail) |
| Comptes de test (un par rôle) | `ADMIN_TENANT`, `CTC_PM`, `CTC_MANAGER`, `CTC_COFI`, `CE_SECRETARY`, `CE_COORDINATOR`, `CE_MEMBER`, `PHARMACIST` (`<rôle>@dev.clinitrak.local`, listés dans `scripts/dev/.generated/dev-accounts.json`) ; un compte **externe** (sponsor) créé via `/exchange/register` |
| Données | créées par les scénarios, avec un suffixe unique par exécution (sponsor, étude, contrat, médicament) |

Notes : à la main, se connecter avec un navigateur par rôle (fenêtres privées) pour passer d'un rôle à l'autre sans se déconnecter.
Les scénarios automatisés se reconnectent à chaque changement de rôle par le vrai formulaire de connexion.

## 1. Flux à tester

### Étape 1 — Définir les champs personnalisés (ADMIN_TENANT) — scénario D
1. **Administration → Personnalisation → Champs configurables** (`/admin/personalization/fields`).
2. Créer pour l'objet « Études cliniques » un champ texte (ex. `numero_interne`). Pour « Factures » : `bon_commande` (texte), coché **Imprimable**. Pour « Études cliniques » : un champ **sensible** `commentaire_confidentiel`, lisible et modifiable par `ctc pm` seulement.
3. Voir : les champs apparaissent dans la liste avec les badges « Sensible » / « Imprimable » ; la case « Imprimable » est impossible (désactivée) sur un champ sensible.
4. **Saisie et visibilité** : CTC_PM crée une étude en remplissant les deux champs à l'étape 2 du formulaire ; la fiche affiche les valeurs. CTC_COFI (rôle non listé) ouvre la même fiche : la valeur ordinaire est lisible, le champ sensible est absent (écran et API).

### Étape 2 — Demande d'étude (deux entrées), création de l'étude, soumission
Une demande d'étude arrive **soit** du portail externe (2A), **soit** d'une saisie interne (2B). Dans les deux cas, l'étude est ensuite créée puis soumise.

**2A — Demande d'étude via le portail externe (sponsor)** — scénario A
1. *Inscription* sur `/exchange/register` (prénom, nom, e-mail, organisation, rôle « Firme pharmaceutique », mot de passe) : message « Un e-mail de vérification vous a été envoyé ».
2. *Valider l'e-mail* : le courriel est lu dans MailHog ; le lien `<portail>/exchange/verify?token=…` ouvre la page de vérification : « Adresse e-mail vérifiée » et lien « Se connecter ».
3. *Connexion* sur `/exchange/login` (le tenant `saintluc` est envoyé en en-tête) : redirection vers `/exchange/tracking`.
4. *Dépôt de la demande* sur `/exchange/submit` : module cible « Centre de Thérapie Cellulaire (CTC) », type « Nouvelle étude », titre, équipe, documents (facultatifs), déclarations ; **Soumettre la demande**. La demande est `SUBMITTED`.
5. *Suivi* sur `/exchange/tracking` : la demande est listée avec son statut ; la sélectionner affiche son détail ; messagerie `/exchange/messages/:id`.
6. **Traitement par le personnel** (rôle `CTC_MANAGER`, ou `CE_MEMBER`), écran **Demandes d'échange** (`/exchange-requests`) : la liste affiche la demande et le compteur « À traiter » ; ouvrir le détail par la référence `DE-…` ; **Prendre en charge** (confirmer : `UNDER_REVIEW`) ; écrire au demandeur dans la messagerie ; **Accepter** (confirmer : `ACCEPTED`). Il n'y a pas d'acceptation directe depuis `SUBMITTED`. Le sponsor voit « Acceptée » côté portail.
7. **CTC_MANAGER crée l'étude depuis la demande** : `/studies/new?fromRequest=<id>` (lien « Créer l'étude » du détail de la demande) ; la bannière indique la demande d'origine, titre et description sont préremplis ; à la création, le formulaire lie la demande à l'étude et revient sur la demande.
8. **Liaison** : normalement automatique. Si elle échoue (A4 le signale), CTC_MANAGER utilise **Lier à une étude existante** (recherche par titre, « Lier cette étude »). Le détail affiche « Étape suivante : soumettre l'étude ».
9. **Soumettre l'étude** (CTC_MANAGER) : fiche étude → **Modifier le statut** → « Soumis » (statut `SUBMITTED`).

**2B — Demande d'étude interne** — scénario B
1. CTC_PM : **Études → Nouvelle étude** (`/studies/new`) : titre, type, sponsor, investigateur ; à l'étape 2, remplir le champ configurable.
2. **Créer l'étude** : statut **Brouillon**, la fiche affiche le champ configurable.
3. **Modifier le statut** → « Soumis ».

À la fin de l'étape 2, une étude est au statut `SUBMITTED` : c'est le point de départ des étapes suivantes.

### Étape 3 — Demande d'avis au comité d'éthique (CE_SECRETARY) — scénario C1
1. **Éthique → Avis → Nouvel avis** (`/ethics/reviews/new`) : saisir l'**identifiant (UUID)** de l'étude (le formulaire n'offre pas de liste), type d'avis « Initial », rapporteur ; **Suivant** ; date de soumission ; **Soumettre l'avis**.
2. Voir : « Avis CE soumis avec succès. », un numéro CE est généré (séquence), l'avis est **En attente** dans la liste `/ethics/reviews`.
3. Facultatif (manuel) : planifier une **réunion** (`/ethics/meetings`), y rattacher l'avis, ouvrir le détail (`/ethics/meetings/:id`) et saisir un champ personnalisé de réunion si défini.

### Étape 4 — Décision du comité (CE_COORDINATOR), puis étude approuvée et en cours (CTC_PM) — scénario C1
1. **Éthique → Avis → Décision** (`/ethics/reviews/:id/decision`) : choisir **Approuvé**, date de décision ; **Enregistrer la décision** (tester aussi « Informations complémentaires » puis re-soumettre, à la main).
2. Voir : « Décision enregistrée. », l'avis passe à **Approuvé** ; il n'est plus modifiable (garde d'état sur les champs personnalisés) ; un courrier peut être généré (`/ethics/correspondence`, PDF).
3. CTC_PM, fiche de l'étude : **Modifier le statut** → « Approuvé » puis « En cours ».

### Étape 5 — Dossier CTC et contrat financier (CTC_MANAGER) — scénario C2
1. **CTC → Études promoteur → Nouvelle** (`/ctc/sponsor-studies/new`) : UUID de l'étude, chef de projet, budget ; **Créer** ; la fiche « Dossier CTC de l'étude » s'ouvre.
2. **CTC → Contrats financiers** (`/ctc/financials`) : **Nouveau contrat** (étude, type « Convention », date, montant = **total HT à étaler**, devise).
3. Ouvrir **Plan** : client à facturer, TVA, échéances (leur somme doit égaler le montant ; « Somme conforme » s'affiche) ; **Enregistrer le plan** ; le tableau indique « 2 échéance(s) ».
4. **Activer** le contrat : **il n'existe pas de bouton** ; par l'API `PATCH /api/v1/ctc/financial-contracts/{id}/status` avec `{"status":"ACTIVE"}`.
5. Voir : le contrat passe **Actif** ; le bouton devient **Avenant** ; l'avenant exige un motif ; les échéances déjà facturées ne peuvent plus changer.

### Étape 6 — Facturation (CTC_COFI) — scénario C3
1. **Brouillons** : le job quotidien `billingDueJob` crée les brouillons des échéances échues. Avant le déclenchement, ADMIN_TENANT renseigne les **paramètres de facturation** (vendeur, TVA ; indispensables au PDF) et le **rôle à prévenir** (CTC_COFI). En recette, déclencher le job par l'API batch (`POST /api/v1/batch/jobs/billingDueJob/trigger`, rôle `ADMIN_TENANT`) ; un courriel « brouillon(s) de facture à relire » arrive dans MailHog si le rôle destinataire est réglé dans **Facturation → Paramètres**. À défaut, créer la facture à la main par `/billing/new` (scénario C3.6).
2. **Facturation** (`/billing`) : ouvrir le brouillon, remplir `bon_commande` (panneau « Champs personnalisés » → **Enregistrer**), **Émettre** (confirmer ; numéro continu attribué).
3. **PDF** : bouton **PDF**, fichier `facture-<numéro>.pdf`. Voir : le PDF contient les mentions légales inchangées **et** un bloc « Informations complémentaires » avec le bon de commande (absent si aucun champ imprimable n'est actif).
4. **Marquer payée** ; créer une **note de crédit** partielle (motif, ligne, montant HT, TVA) : un brouillon de note est créé.
5. **Facturation → Profils d'export** (`/billing/exports`) : créer un profil avec la colonne « Champs personnalisés → bon_commande », exporter la période en CSV : la colonne et la valeur apparaissent.

### Étape 7 — Pharmacie (PHARMACIST) — scénario C4
1. **Pharmacie → Médicaments → Nouveau** (`/pharmacy/drugs/new`) : créer « Médicament démo » (étude, nom, forme, catégorie, lot ; champs personnalisés si définis).
2. **Réception de stock** (`/pharmacy/receive`) puis **Stocks** (`/pharmacy/stocks`) : le lot reçu est listé, au statut **Quarantaine**. **Le libérer** (icône crayon « Changer le statut » : QUARANTINE vers AVAILABLE) : sans cela, la dispensation est refusée (« Stock insuffisant : 0 disponible(s) »).
3. **Dispensations** (`/pharmacy/dispensations`) : dispenser à un patient (code patient, étude, médicament, visite, quantité, UUID du pharmacien et du prescripteur) ; saisir un champ personnalisé sur la dispensation créée si défini.
4. Voir : « Dispensation enregistrée avec succès. », le stock diminue de la quantité dispensée ; une alerte de péremption/stock critique apparaît sur le tableau de bord si les seuils sont atteints (manuel).

### Étape 8 — Recherche, filtre et exports (manuel, hors scénarios Playwright)
1. **Études** : filtrer par `numero_interne = …` (filtre par champ) ; **Exporter (Excel)** : la colonne du champ est présente ; le champ sensible est absent pour un rôle non autorisé.
2. **Éthique → Avis** et **CTC → Études promoteur** : **Exporter (Excel)**.
3. **Documents** : filtre par champ personnalisé (sur la page chargée).
4. **Portail externe** : champs personnalisés **ouverts aux externes** dans l'assistant de demande (à configurer à l'étape 1 en cochant un rôle externe) ; messagerie avec le personnel (`/exchange/messages/:id` côté sponsor, détail de la demande côté personnel).

### Étape 9 — Coordination : prise en charge, attribution au comité, étude, contrat, facture (CTC_COORDINATOR, CE_SECRETARY) — scénario H
1. **Demande** : un demandeur externe soumet une demande « Nouvelle étude » par le portail (`/exchange/submit`).
2. **Prise en charge** : `CTC_COORDINATOR` ouvre `/exchange-requests`, la demande a « — » comme propriétaire ; dans le détail **Prendre en charge** : elle passe « En cours d'examen » et son propriétaire est le coordinateur (colonne « Propriétaire », case « Mes demandes »).
3. **Attribution** : **Attribuer à…** (liste filtrable alimentée par `GET /api/v1/users/assignable`), choisir `CE_SECRETARY`, **Attribuer** : « Demande attribuée à … » ; un courriel d'attribution (lien vers la demande) arrive dans MailHog.
4. **Comité restreint** : `CE_SECRETARY` ne voit dans `/exchange-requests` que les demandes qui lui sont attribuées (404 sur les autres), en lecture seule (ni « Prendre en charge », « Accepter », « Rejeter », « Demander des informations », « Attribuer à… » ni liaison d'étude) ; il peut écrire dans la messagerie.
5. **Demandeur** : le suivi de la demande affiche « Votre interlocuteur : <nom> ».
6. **Étude, contrat, facture** : `CTC_COORDINATOR` **Accepte**, crée l'étude liée (`/studies/new?fromRequest=…`), crée le contrat financier (`/ctc/financials`), saisit son plan, l'**Active** (bouton), puis crée une facture manuelle par `/billing/new`.
7. **Droits (API)** : `CTC_COORDINATOR` reçoit 403 sur `DELETE /api/v1/ctc/financial-contracts/{id}` (réservé à `CTC_MANAGER`) ; `CE_SECRETARY` reçoit 403 sur `PATCH /api/v1/exchange/internal/requests/{id}/status`.

### Étape 10 — Circuit CTC → comité d'éthique avec avis officiel (CTC_MANAGER, CE_SECRETARY) — scénario I
1. **Demande** : le demandeur externe choisit « Entité à contacter » = **Centre de recherche clinique (CTC)** dans `/exchange/submit` et soumet.
2. **Prise en charge par le responsable** : `CTC_MANAGER` (pas le coordinateur) ouvre la demande (« Non attribuée »), **Prendre en charge** : il en est le propriétaire (aucune mention « Transmise par » quand on se l'est attribuée soi-même).
3. **Transmission** : **Transmettre au CE** (le panneau ne propose que des rôles du comité) vers `CE_SECRETARY` : « Demande transmise à … », « Transmise par … », courriel d'attribution (lien seul, jamais le titre) dans MailHog.
4. **Comité en lecture seule + avis** : `CE_SECRETARY` voit la demande CTC (`canProcess` faux, `canOpine` vrai, `canAssign` faux) : aucun bouton de traitement, d'attribution ni de liaison, 403 sur le changement de statut ; il **rend un avis** (verdict + commentaire obligatoire, le bouton reste désactivé sinon).
5. **Retour au responsable** : `CTC_MANAGER` lit l'avis dans « Avis du comité » (sans formulaire) et reçoit le courriel « Avis du comité sur une demande d'échange » : lien seulement, ni verdict, ni texte de l'avis, ni titre.
6. **Demandeur externe** : le suivi affiche « Le comité d'éthique a rendu son avis » mais ni le verdict ni le texte (API externe : `committeeOpinionReceived` seul, `latestOpinionVerdict` nul, `opinionsCount` 0, liste des avis refusée).
7. **Clôture** : `CTC_MANAGER` **Accepte** et crée l'étude liée (`/studies/new?fromRequest=…`).
8. **Droits (API)** : `CTC_MANAGER` et `CTC_COORDINATOR` reçoivent 403 sur `POST .../opinions` ; un avis est immuable (`PUT`/`DELETE` refusés, avis inchangé) ; un avis sur une demande acceptée est refusé (409).

### Étape 11 — Demande directe au comité d'éthique (CE_SECRETARY, CE_COORDINATOR) — scénario J
1. **Demande** : le demandeur choisit « Entité à contacter » = **Comité d'éthique** ; les secrétaires et coordinateurs du CE reçoivent un courriel « Nouvelle demande d'échange à traiter » (lien et libellé de la destination, jamais le titre) ; ni le pharmacien ni `CTC_MANAGER` ne sont prévenus.
2. **File commune** : `CE_SECRETARY` la voit dans `/exchange-requests` sans propriétaire (entité « Comité d'éthique », `canProcess` vrai, pas de « Créer l'étude » : réservé au CTC) et la **prend en charge**.
3. **Messagerie** : le comité écrit, le demandeur répond depuis `/exchange/messages/:id`, la réponse apparaît côté personnel.
4. **Avis puis acceptation** : `CE_SECRETARY` rend un avis (Favorable) puis **Accepte**.
5. **Autres rôles** : `CE_COORDINATOR` la voit aussi (liste, détail, avis) ; `PHARMACIST` ne la voit ni dans la liste ni par l'API (404 sur messagerie et avis).
6. **Étude** : après acceptation, **Lier à une étude existante** (recherche par titre, « Lier cette étude »).

### Étape 12 — Entités d'échange configurables (ADMIN_TENANT) — scénario K
1. **Création** : `ADMIN_TENANT` ouvre `/admin/exchange-destinations`, **Nouvelle entité** : code `E2E_<exécution>` (format validé à l'écran), libellé, rôle destinataire `CE_COORDINATOR`.
2. **Portail** : l'entité figure dans « Entité à contacter » ; le demandeur y dépose une demande ; courriel de file au coordinateur du CE.
3. **File par rôle** : seul `CE_COORDINATOR` (rôle destinataire) la voit et la traite (`CE_SECRETARY`, `PHARMACIST`, `CTC_COFI` : absente de la liste, 404 sur la messagerie) ; `CTC_MANAGER` garde l'accès à toutes les destinations.
4. **CTC** : son bouton « Désactiver » est désactivé et le serveur refuse la désactivation (409).
5. **Pharmacie / Facturation** : `PHARMACIST` voit et traite une demande `PHARMACY`, pas une demande `BILLING` ; `CTC_COFI` voit et traite une demande `BILLING`, pas une demande `PHARMACY`.
6. **Désactivation** : l'entité créée est désactivée (« Non », bouton « Activer ») ; elle disparaît du portail (écran et API) mais sa demande reste traitable. Un nettoyage final désactive l'entité même si un test échoue, et referme Pharmacie/Facturation si le scénario les a ouvertes.

## 2. Points à surveiller (risques connus)

- **Aucune migration n'a jamais tourné sur PostgreSQL** : le premier démarrage réel peut échouer sur une migration ; commencer par démarrer les services un à un et lire les logs Liquibase.
- **Un seul compte pour le flux demande → étude** : `CTC_MANAGER` accepte la demande, crée l'étude, la lie et la soumet (study-service et `/studies` lui sont ouverts). Si la liaison automatique échoue malgré tout, A4 échoue (assertion souple) avec un message clair et A5 lie à la main (annotation « repli »). B1 et la suite du comité restent faites par `CTC_PM`.
- **Courriel de vérification** : envoyé par exchange-service (hôte SMTP et URL du portail à configurer) ; si MailHog reste vide, A1 échoue en le disant (repli `E2E_VERIFY_COMMAND`).
- **Garde `/billing` et CTC_MANAGER** : la route `/billing` n'inclut pas `CTC_MANAGER` ; la facturation est faite par `CTC_COFI`, comme dans le flux.
- **Contrat financier : pas de bouton d'activation** ; la facturation exige un contrat `ACTIVE` (étape 5.4 par l'API).
- **Demandes d'échange existantes** : appeler une fois `POST /api/v1/exchange/admin/tenant-reattachment` (ADMIN_TENANT) pour rattacher les anciennes demandes au tenant canonique.
- **Écran du personnel : limites** : les documents joints de la demande sont listés mais non téléchargeables (aucun point d'accès interne) ; « Demander des informations » et « Rejeter » ne sont pas couverts par les scénarios (manuel).
- **Connexion et tenant** : le formulaire de connexion déduit le tenant du domaine de l'e-mail (`x@dev.clinitrak.local` → `dev`) et le mémorise ; le tenant de recette est `saintluc`. Les scénarios forcent l'en-tête `X-Tenant-ID` quand les deux diffèrent.
- **Mentions légales du PDF** : non validées par la comptabilité (le scénario ne contrôle que le numéro, le client et le bloc « Informations complémentaires »).

## 3. Scénarios Playwright (`e2e/`)

Installation et lancement : voir [`e2e/README.md`](../e2e/README.md). Une vidéo par test est enregistrée (`e2e/test-results/`), le rapport HTML est dans `e2e/playwright-report/`.

| Étape du document | Fichier de test | Tests |
|---|---|---|
| 1 — Champs personnalisés | `e2e/tests/01-champs-personnalises.spec.ts` | D1 champ texte, D2 champ imprimable, D3 champ sensible, D4 saisie et visibilité |
| 2A — Demande d'étude via le portail | `e2e/tests/02-demande-etude-portail.spec.ts` | A1 inscription + e-mail (MailHog) + page de vérification + connexion, A2 dépôt + suivi, A3 traitement par l'écran du personnel (prise en charge, message, acceptation), A4 création de l'étude depuis la demande, A5 liaison (automatique, sinon manuelle) + étape suivante, A6 soumission |
| 2B — Demande d'étude interne | `e2e/tests/03-demande-etude-interne.spec.ts` | B1 création + soumission |
| 3 et 4 — Comité d'éthique | `e2e/tests/04-comite-ethique.spec.ts` | C1.1 avis, C1.2 décision, C1.3 étude Approuvé puis En cours |
| 5 — Dossier CTC et contrat | `e2e/tests/05-contrat-financier.spec.ts` | C2.1 dossier promoteur, C2.2 contrat, C2.3 plan, C2.4 activation (bouton « Activer ») + avenant |
| 6 — Facturation | `e2e/tests/06-facturation.spec.ts` | C3.1 job batch → brouillon, C3.2 champ + émission, C3.3 PDF, C3.4 paiement + note de crédit, C3.5 profil d'export, C3.6 facture manuelle |
| 7 — Pharmacie | `e2e/tests/07-pharmacie.spec.ts` | C4.1 médicament, C4.2 réception, C4.3 dispensation |
| 8 — Recherche, filtre, exports | — (manuel) | — |
| 9 — Coordination et attribution | `e2e/tests/08-coordinateur-attribution.spec.ts` | H1 dépôt du demandeur, H2 prise en charge (propriétaire, « Mes demandes »), H3 attribution à CE_SECRETARY + courriel MailHog, H4 comité en lecture seule + messagerie + demandes d'autrui invisibles, H5 « Votre interlocuteur », H6 acceptation + étude liée, H7 contrat + plan + « Activer », H8 facture manuelle, H9 refus 403 (API) |
| 10 — Circuit CTC → CE avec avis | `e2e/tests/09-circuit-ce-avis.spec.ts` | I1 dépôt (choix du CTC), I2 prise en charge par CTC_MANAGER, I3 « Transmettre au CE » + courriel, I4 CE en lecture seule + avis, I5 avis lu + courriel sans texte, I6 vue du demandeur, I7 acceptation + étude liée, I8 403/immuabilité (API) |
| 11 — Demande directe au CE | `e2e/tests/10-demande-directe-ce.spec.ts` | J1 dépôt + courriels de file, J2 file commune + prise en charge, J3 messagerie, J4 avis + acceptation, J5 CE_COORDINATOR oui / PHARMACIST 404, J6 liaison à une étude existante |
| 12 — Entités configurables | `e2e/tests/11-entites-echange.spec.ts` | K1 création de l'entité (admin), K2 portail + demande, K3 file du rôle destinataire, K4 CTC non désactivable, K5 Pharmacie, K6 Facturation, K7 désactivation + disparition du portail |

Les fichiers s'exécutent dans l'ordre 01 → 11 et partagent leurs données ; lancés seuls, ils préparent leurs prérequis par l'API (annotation « préparation » dans le rapport).
Ce que les scénarios font **par l'API faute d'écran** : le déclenchement du job de brouillons (C3.1) et la préparation des prérequis d'un fichier lancé seul. Ailleurs l'API ne sert qu'à vérifier l'état obtenu par l'écran. Navigateur : Chrome du système (`E2E_BROWSER_CHANNEL`).
