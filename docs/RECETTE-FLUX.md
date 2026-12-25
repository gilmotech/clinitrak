# Recette — flux de bout en bout (étude → comité d'éthique → contrat → facturation → pharmacie)

Document de recette **à dérouler à la main** sur un environnement démarré (base, services, frontend). Il a été écrit
**sans pouvoir exécuter l'application** (aucun Docker ici) : les routes, rôles et statuts viennent du code, mais les libellés exacts des
boutons et les messages sont à confirmer pendant la première exécution. Chaque étape dit quoi faire, qui le fait, et ce qu'on doit voir.

## 0. Préparation

| Élément | Valeur |
|---|---|
| Environnement | `docker compose up -d` (postgres, redis, minio, mailhog) + services + `npm start` (frontend `http://localhost:4200`) |
| Établissement | un tenant de test avec les modules **CTC, ETHICS, PHARMACY, BILLING, DOCUMENT, EXCHANGE** et l'option **CUSTOM_FIELDS** |
| Courriels | MailHog `http://localhost:8025` (courriels du comité, des brouillons de facture) |
| Comptes de test (un par rôle) | `ADMIN_TENANT`, `CTC_PM`, `CTC_MANAGER`, `CTC_COFI`, `CE_SECRETARY`, `CE_COORDINATOR`, `PHARMACIST` ; un compte **externe** (sponsor) créé via `/exchange/register` |
| Données | un sponsor « Sponsor Test », une étude « Étude démo A », un médicament « Médicament démo » |

Notes : se connecter avec un navigateur par rôle (fenêtres privées) pour passer d'un rôle à l'autre sans se déconnecter.

## 1. Flux à tester

### Étape 1 — Définir les champs personnalisés (ADMIN_TENANT)
1. Menu **Administration → Personnalisation → Champs**.
2. Créer pour l'objet « Études cliniques » le champ `numero_interne` (texte, obligatoire). Pour « Factures » : `bon_commande` (texte), coché **imprimable**. Pour « Études » : un champ **sensible** `commentaire_confidentiel`.
3. Voir : les champs apparaissent dans la liste avec les badges « Sensible » / « Imprimable » ; la case « imprimable » est impossible sur un champ sensible.

### Étape 2 — Demande de création d'étude (CTC_PM)
1. **Études → Nouvelle étude** (`/studies/new`) : remplir les informations ; à l'étape 2, remplir `numero_interne`.
2. Enregistrer : statut **Brouillon**, puis passer l'étude en **Soumis** (changement de statut sur la fiche).
3. Voir : la fiche affiche `numero_interne` ; le champ sensible n'est pas visible pour un rôle non listé.

### Étape 3 — Demande d'avis au comité d'éthique (CE_SECRETARY)
1. **Éthique → Avis → Nouvel avis** (`/ethics/reviews/new`) : choisir l'étude, le type d'avis, la date de soumission.
2. Voir : un numéro CE est généré (séquence) ; l'avis est **En attente**.
3. Planifier une **réunion** (`/ethics/meetings`), y rattacher l'avis, ouvrir le détail (`/ethics/meetings/:id`) et saisir un champ personnalisé de réunion si défini.

### Étape 4 — Décision du comité (CE_COORDINATOR)
1. **Éthique → Avis → Décision** (`/ethics/reviews/:id/decision`) : choisir **Approuvé** (tester aussi « Informations complémentaires requises » puis re-soumettre).
2. Voir : l'avis passe à **Approuvé** ; il n'est plus modifiable (garde d'état sur les champs personnalisés) ; un courrier peut être généré (`/ethics/correspondence`, PDF).
3. Repasser sur l'étude (CTC_PM) : la passer à **Approuvé** puis **En cours**.

### Étape 5 — Dossier CTC et contrat financier (CTC_MANAGER, CTC_COFI)
1. **CTC → Études promoteur → Nouvelle** (`/ctc/sponsor-studies/new`) : créer le dossier (chef de projet, budget).
2. **CTC → Financier** (`/ctc/financials`) : créer le **contrat** (type, date, montant = **total HT à étaler**), puis ouvrir **Plan** : saisir client, TVA, échéances (leur somme doit égaler le montant) et enregistrer ; **activer** le contrat.
3. Voir : le contrat passe **Actif** ; l'avenant exige un motif ; les échéances déjà facturées ne peuvent plus changer.

### Étape 6 — Facturation (CTC_COFI)
1. Le job quotidien crée les **brouillons de facture** des échéances échues (en recette : le déclencher via l'endpoint batch ou attendre le job) ; un courriel « brouillons à valider » arrive dans MailHog.
2. **Facturation** (`/billing`) : ouvrir un brouillon, remplir `bon_commande`, **Émettre** (numéro continu), télécharger le **PDF**.
3. Voir : le PDF contient les mentions légales inchangées **et** un bloc « Informations complémentaires » avec le bon de commande ; marquer la facture **Payée** ; créer une **note de crédit** partielle.
4. **Facturation → Exports** (`/billing/exports`) : créer un profil avec la colonne « Champs personnalisés → bon_commande », exporter en CSV : la colonne apparaît.

### Étape 7 — Pharmacie (PHARMACIST)
1. **Pharmacie → Médicaments → Nouveau** (`/pharmacy/drugs/new`) : créer « Médicament démo » (avec champs personnalisés si définis).
2. **Réception de stock** (`/pharmacy/receive`) puis **Stocks** (`/pharmacy/stocks`).
3. **Dispensations** (`/pharmacy/dispensations`) : dispenser à un patient (code patient, visite, quantité) ; saisir un champ personnalisé sur la dispensation créée.
4. Voir : le stock diminue ; une alerte de péremption/stock critique apparaît sur le tableau de bord si les seuils sont atteints.

### Étape 8 — Portail externe (sponsor)
1. `/exchange/register` : créer le compte externe, vérifier l'e-mail (MailHog), se connecter (`/exchange/login`).
2. **Nouvelle demande** (`/exchange/submit`) : renseigner la demande ; les champs personnalisés **ouverts aux externes** apparaissent (à configurer à l'étape 1 en cochant un rôle externe en lecture/écriture).
3. Suivi (`/exchange/tracking`) ; messagerie (`/exchange/messages/:id`).
4. Côté personnel : la demande doit être retrouvée (voir « Points à surveiller »).

### Étape 9 — Recherche, filtre et exports
1. **Études** : filtrer par `numero_interne = …` (filtre par champ) ; **Exporter (Excel)** : la colonne du champ est présente ; le champ sensible est absent pour un rôle non autorisé.
2. **Éthique → Avis** et **CTC → Études promoteur** : **Exporter (Excel)**.
3. **Documents** : filtre par champ personnalisé (sur la page chargée).

## 2. Points à surveiller (risques connus)

- **Aucune migration n'a jamais tourné sur PostgreSQL** : le premier démarrage réel peut échouer sur une migration ; commencer par démarrer les services un à un et lire les logs Liquibase.
- **Portail externe** : un correctif de passerelle vient d'être posé (jeton externe accepté sur `/api/v1/exchange/requests/**`) mais n'a jamais été essayé ; si le suivi du sponsor répond 401, c'est le premier endroit à regarder.
- **Demandes d'échange existantes** : appeler une fois `POST /api/v1/exchange/admin/tenant-reattachment` (ADMIN_TENANT) pour rattacher les anciennes demandes au tenant canonique.
- **Écran du personnel pour les demandes d'échange** : il n'existe pas ; les statuts et la messagerie ne se testent que par l'API interne.
- **Mentions légales du PDF** : non validées par la comptabilité.

## 3. Une recette en vidéo

Je ne peux pas filmer l'application tant qu'elle ne tourne pas ici. Deux options une fois l'environnement démarré :
1. **Enregistrement manuel** (le plus rapide) : dérouler les étapes 1 à 9 avec un enregistreur d'écran, un rôle par fenêtre.
2. **Scénario Playwright** : un test de bout en bout reprenant ces étapes, avec l'option `video: 'on'` de Playwright, rejouable à chaque version. Je peux l'écrire à partir de ce document ; il ne pourra être exécuté que sur un environnement démarré.
