# Billing Service (port 8087)

Facturation d'un établissement (tenant) : factures à un client (promoteur, sponsor…), liées optionnellement à une étude
et à un contrat CTC. Module vendable `BILLING` (contrôlé au gateway sur `/api/v1/billing/**`). Base : `clinitrak_billing`.

**Périmètre : factures et notes de crédit, PDF, échéances de contrat (à la demande ou par le job batch quotidien), export comptable modulaire (csv, json), brouillons saisis par la pharmacie et l'éthique.**
Pas d'envoi par e-mail, pas de SAP/Peppol natif (voir « À faire »).

## Droits

> **Pharmacie et comité d'éthique** (`ROLE_PHARMACIST`, `ROLE_CE_SECRETARY`, `ROLE_CE_COORDINATOR`) peuvent **créer des brouillons de facture**
> (origine `PHARMACY` / `ETHICS`, colonne `origin`, V5) mais uniquement **les leurs** : ils ne voient, modifient et suppriment que
> les brouillons qu'ils ont créés (404 pour les autres), ne peuvent pas rattacher un contrat, et ne peuvent ni émettre, ni payer,
> ni annuler, ni créditer, ni imprimer, ni exporter, ni voir les paramètres ou le compteur de retards (403). **L'émission reste à la
> comptabilité**, qui voit tous les brouillons. Le module BILLING doit être souscrit par le tenant. Un utilisateur cumulant pharmacie
> et éthique est rattaché à la pharmacie. Règle à valider par le métier (qui facture quoi, tarifs, validation).


`ROLE_CTC_COFI`, `ROLE_CTC_PM`, `ROLE_ADMIN_TENANT`, `ROLE_SUPER_ADMIN` (lecture et écriture). Toutes les données sont
bornées au tenant du JWT : une facture d'un autre tenant répond 404, une requête sans tenant 403.

## Endpoints (`/api/v1/billing/invoices`)

| Méthode | Chemin | Effet |
|---|---|---|
| GET | `/` | Recherche paginée (`status`, `studyId`, `type` = `INVOICE`/`CREDIT_NOTE`, taille de page ≤ 100) |
| GET | `/overdue-count` | Nombre de factures émises en retard |
| GET | `/{id}` | Détail (lignes, totaux, indicateur `overdue`) |
| POST | `/` | Crée un **brouillon** (201) |
| POST | `/from-contract` | Génère le **brouillon** de la prochaine échéance d'un contrat CTC **sans échéancier** (voir ci-dessous) |
| POST | `/from-contract/{contractId}/due` | Génère les brouillons des échéances **dues** d'un contrat **avec échéancier daté** (201, liste éventuellement vide) ; corps facultatif `{ upTo }` |
| PUT | `/{id}` | Remplace le contenu d'un brouillon |
| DELETE | `/{id}` | Supprime un brouillon (suppression logique) |
| POST | `/{id}/issue` | Émet : numéro attribué, facture figée. Corps facultatif `{ "date": "AAAA-MM-JJ" }` |
| POST | `/{id}/pay` | Marque payée (date facultative) |
| POST | `/{id}/cancel` | Annule ; `{ "reason": "…" }` obligatoire |
| POST | `/{id}/credit-notes` | Crée le **brouillon** d'une note de crédit (201) : `{ reason, lines? }` |
| GET | `/{id}/credit-notes` | Notes de crédit de la facture (annulées comprises) |
| GET | `/{id}/pdf` | PDF d'une facture ou note de crédit **émise** (`application/pdf`, pièce jointe) |
| GET | `/contracts/{contractId}/installments` | Rangs des échéances d'un contrat déjà facturées (appelé par ctc-service pour un avenant ; CTC_MANAGER, COFI, PM, ADMIN_TENANT, SUPER_ADMIN) |
| GET | `/exports` | Formats d'export comptable disponibles (`csv`, `json`) |
| GET | `/exports/{format}?from=&to=` | Export des documents numérotés dont la date d'émission est dans la période (un an maximum), pièce jointe |
| GET / PUT | `/api/v1/billing/settings` | Paramètres du vendeur : lecture rôles financiers et service batch (204 si absents), écriture ADMIN_TENANT/SUPER_ADMIN ; `draftNotificationRole` (V6, optionnel : CTC_COFI, CTC_PM, ADMIN_TENANT) désigne qui est prévenu par e-mail des brouillons créés par le job |

## Règles (à valider par le métier et la comptabilité)

- `DRAFT` → `ISSUED` → `PAID` ; `DRAFT` ou `ISSUED` → `CANCELLED` ; `PAID` et `CANCELLED` sont finaux. Autre → 409.
- **Numérotation** `AAAA-NNNNN`, continue par tenant et par année **de la date d'émission**, attribuée à l'émission seulement
  (un brouillon n'a pas de numéro, donc pas de trou) ; compteur verrouillé en base (`invoice_sequences`) ; unicité
  `(tenant, numéro)` en base. Une facture émise puis annulée garde son numéro.
- **Montants calculés côté serveur** : HT de ligne = quantité × prix unitaire arrondi au centime ; TVA arrondie **par ligne**
  (demi-supérieur) ; les totaux sont les sommes. Aucun montant n'est accepté du client.
- **Le taux de TVA est saisi explicitement par ligne** (0 pour exonéré) : aucun taux par défaut n'est supposé.
- Une facture émise n'est plus modifiable ni supprimable. Émission refusée si total ≤ 0, date dans le futur ou échéance
  antérieure à l'émission. Paiement : date entre l'émission et aujourd'hui.
- `studyId` et `contractId` sont de simples références (non vérifiées auprès de study/ctc-service).

## Notes de crédit (`POST /{id}/credit-notes`)

Une note de crédit est un document `docType = CREDIT_NOTE` (colonnes `doc_type`, `credited_invoice_id`, migration V2) qui corrige
une facture **émise ou payée** sans la modifier. Choix par défaut, **à valider par la comptabilité** :

- Montants stockés **en positif** ; le sens (crédit) est porté par le type. Les exports devront appliquer le signe.
- **Série de numéros distincte** `NC-AAAA-NNNNN`, continue par tenant et par année d'émission (compteur par type).
- Corps `{ reason (obligatoire), lines? }`. Sans lignes : crédit **total** (copie des lignes de la facture), refusé s'il existe
  déjà une note active. Avec lignes : le cumul des notes non annulées ne dépasse jamais la facture, en HT **et** en TTC (409).
- Cycle : `DRAFT` → `ISSUED` (même endpoint `issue`). Une note ne se paie pas, ne se modifie pas (supprimer le brouillon et
  recréer) et, une fois émise, ne s'annule pas (une erreur se corrige par une facture rectificative). Un brouillon annulé libère son montant.
- Une note de crédit ne crédite pas une autre note ; elle ne reprend pas `contractId` (les échéances de contrat ne sont pas rouvertes).
- Le remboursement effectif n'est pas suivi (pas de statut « remboursée »).

## PDF et paramètres du vendeur

- `billing_settings` (V3), une ligne par tenant : dénomination, adresse et **numéro de TVA obligatoires**, IBAN/BIC, conditions de
  paiement, mention d'exonération (imprimée si une ligne est à 0 %), pied de page, option « communication structurée ».
  **Sans ces paramètres, le PDF est refusé (409)** : une facture sans identité du vendeur n'est pas valable. Brouillon ou
  document annulé → 409.
- Rendu Flying Saucer (comme ethics/pharmacy), toutes les données saisies sont échappées. Mentions imprimées : numéro et date,
  échéance, vendeur et client (avec TVA), étude, lignes (quantité, prix HT, taux de TVA, total HT), totaux HT/TVA/TTC, mention
  d'exonération, conditions et coordonnées bancaires, communication structurée. Une note de crédit imprime des montants
  précédés de « − », le motif et la référence de la facture corrigée, sans coordonnées de paiement.
- **Informations complémentaires (D5)** : les champs configurables `INVOICE` marqués `printable` (actifs, non système, jamais sensibles,
  lisibles par l'appelant, renseignés) sont imprimés, libellé : valeur, dans un bloc distinct « Informations complémentaires »
  placé après les mentions de paiement et avant le pied de page ; il n'est rendu que s'il y a au moins un champ. Les mentions légales
  ne sont ni modifiées ni déplacées (**validation comptable du bloc non faite**). Libellés et valeurs sont échappés, les retours à la
  ligne conservés, les mots longs coupés ; dates `jj/MM/aaaa`. **Le PDF n'est jamais stocké : il est régénéré à chaque appel de
  `GET /{id}/pdf`**, donc modifier un champ après l'émission change le PDF suivant (décision D4). Les champs sont lus pour le tenant
  courant avec les rôles de l'appelant ; sans utilisateur authentifié, seuls les champs sans restriction de lecture seraient retenus
  (le PDF n'est aujourd'hui généré que dans une requête authentifiée). Les e-mails de facturation existants (brouillons créés, échec
  d'export) sont agrégés et ne reçoivent aucun champ ; il n'existe pas d'e-mail pour une facture précise (rappel de paiement,
  envoi du PDF).
- **Communication structurée** : 10 chiffres (année + numéro sur 6 chiffres) + 2 chiffres de contrôle (modulo 97, 97 si reste nul),
  `+++xxx/xxxx/xxxxx+++`. Dérivée du numéro, donc propre à chaque tenant. **À valider** avec la banque/comptabilité.
- **À valider par la comptabilité** : liste exacte des mentions légales (art. 53 du Code de la TVA et usages), régimes de TVA
  particuliers (autoliquidation, exonérations), langue du document (français seulement), mise en page.

## Export comptable (SAP et autres)

Architecture **modulaire** : chaque format est un bean `InvoiceExporter` (`format()`, `contentType()`, `extension()`, `export(documents)`) ;
ajouter un format (fichier plat SAP, IDoc, UBL/Peppol, autre logiciel) = écrire une classe, sans toucher au reste. Le contrôleur ne
connaît que le nom du format. Documents exportés : tous ceux qui ont un **numéro** (émis, payés, ou annulés après émission : ils
restent comptablement pertinents) dont la date d'émission est dans `[from, to]`, triés par date puis numéro.

| Format | Contenu |
|---|---|
| `csv` | une ligne par ligne de document, `;`, décimale `.`, UTF-8 avec BOM, en-tête ; **notes de crédit en négatif** ; cellules texte commençant par `= + - @` préfixées d'une apostrophe (injection de formules) |
| `json` | un objet par document, lignes imbriquées ; montants **positifs**, le sens est porté par `docType` |

- **Non fait, faute de spécification** : l'import SAP réel (IDoc `INVOIC02`, fichier de saisie FI avec comptes généraux, centres de coût,
  codes TVA SAP) et l'UBL/Peppol (obligatoire en Belgique pour le B2B depuis 2026) : tous deux exigent des données que le service
  n'a pas (adresses structurées, identifiant Peppol, plan comptable du client). Le CSV peut servir de base à un import SAP configuré
  par l'intégrateur ; sinon écrire un exporteur dédié dès que le format cible est connu.
### Profils d'export (colonnes au choix)

`/api/v1/billing/export-profiles` (rôles financiers : CTC_COFI, CTC_PM, ADMIN_TENANT, SUPER_ADMIN) : le métier compose son export.

| Méthode | Chemin | Rôle |
|---|---|---|
| GET | `/columns` | Catalogue des colonnes (code stable, libellé, niveau `DOCUMENT`/`LINE`, type) |
| GET / POST | `/` | Lister / créer un profil (201) |
| PUT / DELETE | `/{id}` | Remplacer / supprimer (suppression logique) |
| GET | `/{id}/file?from=&to=` | Fichier de la période (un an maximum) |

Un profil (table `export_profiles`, V7, propre au tenant, nom unique insensible à la casse) fixe : le **format** (`csv`/`json`), la **granularité**
(`LINE` = une ligne par ligne de facture, `DOCUMENT` = une par document ; les colonnes de niveau ligne sont refusées en `DOCUMENT`), les
**colonnes dans l'ordre** avec **en-tête personnalisé** (libellé du catalogue par défaut ; en-têtes distincts), le séparateur de colonnes
(`;` `,` tabulation `|`), la décimale (`.` ou `,`, différente du séparateur) et le **signe négatif des notes de crédit** (oui/non). 24 colonnes
au catalogue (numéro, statut, dates, client, TVA client, étude, contrat, devise, totaux, ligne, description, quantité, prix, taux, montants de ligne…).
Les codes de colonne sont stockés dans les profils : ne jamais les renommer. Mêmes protections CSV que le format fixe (formules neutralisées,
guillemets). Écran : « Profils d'export » dans la liste de facturation. **Pas encore** : envoi automatique du fichier (e-mail, webhook, SFTP).

**Colonnes « champ personnalisé »** : un champ configurable de facture (objectType `INVOICE`) peut être une colonne, avec le code
`custom:<clé>` (ex. `custom:po_number`) ; `GET /export-profiles/columns` les liste après les colonnes fixes (niveau `DOCUMENT`, donc
permises aussi en granularité `LINE` : valeur répétée sur chaque ligne). Règles :
- À la création/modification, la clé doit correspondre à une définition **active, non système et lisible par l'appelant** ; sinon `400`
  (champ inconnu et champ illisible ne se distinguent pas). Sans en-tête, le libellé du champ au moment de la saisie est enregistré.
- À l'export, les valeurs sont lues en **un seul appel groupé** `CustomValuesService.valuesFor("INVOICE", ids)` (une tranche de 5000
  documents au plus par appel, jamais un appel par ligne ; aucun appel si le profil n'a pas de colonne personnalisée), filtrées par les
  rôles de lecture de l'appelant. Valeur absente, champ désactivé ou illisible : **cellule vide**. Ordre, en-têtes et protections CSV
  (formules neutralisées, guillemets) inchangés ; liste (multi-choix) en csv : valeurs séparées par `; ` ; json : types conservés.
- **Champs `sensitive`** : un administrateur peut les ajouter à un profil et les obtenir dans le téléchargement direct
  (`GET /export-profiles/{id}/run`) puisque `valuesFor` filtre par ses rôles. Dans tout **envoi sortant** (webhook manuel ou planifié,
  appelant technique `ROLE_SERVICE_BATCH`), ils ne sont **jamais exportés** (colonne vide), quel que soit l'auteur du profil : choix
  par défaut conservateur. Les autres champs à rôles de lecture restreints ne sont pas lus par l'appelant technique, donc vides dans un envoi planifié
  sauf si leur liste de rôles de lecture est vide ou contient `ROLE_SERVICE_BATCH`.
- Aucune valeur de champ n'est journalisée.

### Envoi par webhook HTTPS

Le fichier d'un profil peut être envoyé en `POST` à une application externe. **Toujours à la demande d'un utilisateur** (bouton « Envoyer »
après confirmation) : rien ne part automatiquement.

| Méthode | Chemin | Rôle |
|---|---|---|
| GET | `/api/v1/billing/export-destinations` | Destinations (jamais le jeton, seulement `hasToken`) — rôles financiers |
| POST / PUT / DELETE | `/api/v1/billing/export-destinations[/{id}]` | Créer / modifier / supprimer — **ADMIN_TENANT, SUPER_ADMIN** |
| POST | `/api/v1/billing/export-profiles/{id}/send` | `{destinationId, from, to}` : envoie et renvoie la trace (`SENT`/`FAILED`, code HTTP) — rôles financiers |
| GET | `/api/v1/billing/export-profiles/deliveries` | 50 derniers envois |

- **Requête envoyée** : corps = fichier, `Content-Type` du format, `X-CliniTrak-Filename`, plus l'en-tête d'authentification configuré
  (`Authorization` par défaut, valeur saisie telle quelle, ex. `Bearer …`). Succès = réponse 2xx ; la réponse distante n'est ni lue ni stockée.
- **Secret** : le jeton est chiffré en AES-256-GCM avec `BILLING_SECRET_KEY` (32 caractères ; générée par `deploy/install.sh`, **à sauvegarder
  avec le `.env`** : clé perdue = jetons à ressaisir). Sans clé, l'enregistrement d'un jeton est refusé (409). Jamais renvoyé par l'API ni journalisé.
  À la modification, jeton absent = conservé, `clearToken` = supprimé.
- **Protection SSRF** : URL `https` obligatoire, sans identifiants dans l'URL ; adresses localhost, liens locaux, réseaux privés (10/8, 172.16/12,
  192.168/16, fc00::/7), multicast refusées, aucune redirection suivie, délais de 10 s (connexion) et 30 s. `BILLING_EXPORT_ALLOW_PRIVATE_HOSTS=true`
  lève l'interdiction du réseau interne (on-premise). Limite connue : l'adresse est vérifiée à l'enregistrement et à l'envoi, mais Java la résout
  à nouveau à la connexion (rebinding DNS théorique).
- **Historique** (`export_deliveries`, V8) : profil, destination, période, statut, code HTTP, taille, motif court, auteur ; ni fichier ni jeton.
- **Nouvelles tentatives** : jusqu'à 3 essais (pauses 2 s puis 5 s) sur panne réseau, 5xx, 408 ou 429 ; une réponse 4xx (jeton refusé, URL erronée) n'est pas rejouée. Les essais partagent un en-tête `Idempotency-Key` : **le destinataire doit dédoublonner** s'il veut éviter un double traitement (un 5xx peut survenir après réception). Le nombre d'essais figure dans l'historique.
- **Signature** (optionnelle, secret de 16 caractères minimum, chiffré comme le jeton) : en-têtes `X-CliniTrak-Timestamp` (secondes epoch) et `X-CliniTrak-Signature: sha256=<hex>` où `hex = HMAC-SHA256(secret, timestamp + "." + corps)`. Le destinataire recalcule et refuse un horodatage trop ancien (anti-rejeu).
- **Envois planifiés** (`/api/v1/billing/export-schedules`, lecture rôles financiers, écriture administrateurs, `POST /run-due` réservé au service batch) : chaque mois, à partir du jour choisi (1 à 28), le profil est envoyé pour le **mois précédent complet**. Un envoi réussi est mémorisé (`last_run_on`) et jamais rejoué le même mois ; un échec est retenté le lendemain. Créé après son jour du mois, le premier envoi a lieu le mois suivant. Si le profil ou la destination a été supprimé, l'échec est rapporté (job batch en échec) sans bloquer les autres. L'historique distingue `MANUAL` / `SCHEDULED`.
- **Pas encore** : SFTP, e-mail, jour « dernier jour ouvré », envoi du seul delta depuis le dernier envoi. Succès jamais testé contre un vrai serveur HTTPS.

- Pas de marquage « déjà exporté » : l'export est rejouable par période (à cadrer avec la comptabilité).

## Génération depuis un contrat CTC (`POST /from-contract`)

Corps : `{ contractId, installments (1–120), customerName, customerVat?, customerAddress?, vatRate, dueDate? }`.

- Le billing-service lit le contrat dans ctc-service avec **le JWT de l'appelant** (donc uniquement les contrats de son
  tenant) via le nouveau `GET /api/v1/ctc/financial-contracts/{id}` (rôles CTC_MANAGER, CTC_COFI, CTC_PM, ADMIN_TENANT,
  SUPER_ADMIN — la lecture à l'unité n'existait pas, la liste était réservée à CTC_MANAGER).
- **Choix validé** : `amount` du contrat = **total hors TVA à étaler**. Chaque appel crée un brouillon valant total ÷ N
  arrondi au centime ; le N-ième solde le reliquat ; le cumul des factures non annulées ne dépasse jamais le total.
  Une facture annulée libère son échéance.
- Contrat non `ACTIVE`, sans montant, ou échéances toutes générées → 409 ; contrat inconnu → 404 ; ctc-service
  injoignable → 502 (en bundle `billing` seul, sans CTC). Devise, étude et référence du contrat viennent du contrat ;
  le client et le taux de TVA sont saisis (le contrat ne les porte pas).
- Le `billingSchedule` du contrat (mensuel, trimestriel…) n'est **pas** utilisé : le nombre d'échéances est choisi par l'utilisateur.
  Un contrat qui a un **échéancier daté** (voir ci-dessous) refuse ce mode (409).
- Deux appels simultanés peuvent créer deux brouillons pour la même échéance (pas de verrou sur le contrat) : les brouillons
  se contrôlent avant émission.

### Contrat avec échéancier daté (`POST /from-contract/{contractId}/due`)

Le plan de facturation du contrat (ctc-service, `PUT /financial-contracts/{id}/billing-plan`) porte le client, le taux de TVA et des
échéances `(position, date, montant HT)` dont la somme égale le montant du contrat ; il n'est modifiable qu'en `DRAFT`.

- Contrat `ACTIVE` avec plan complet requis (409 sinon). Une échéance est **due** quand sa date ≤ `upTo` (aujourd'hui par défaut).
- Chaque échéance due non encore facturée donne un brouillon (client, TVA, montant du plan, `contract_installment` = position).
  Une échéance déjà couverte par un brouillon ou une facture non annulée est ignorée ; une facture annulée **libère** son échéance.
- Index unique `(tenant, contrat, échéance)` hors annulées (V4) : deux appels simultanés ne créent pas de doublon.
- La date d'échéance de paiement de la facture n'est pas renseignée (à saisir avant émission) ; les brouillons se relisent avant émission.

## À faire / limites

- Génération planifiée : job batch à écrire ; `MonthlyBillingJob` reste désactivé ; pas de lien retour contrat → factures. Avenant : une échéance déjà facturée est figée ; pour la corriger, annuler son brouillon/facture ou créer une note de crédit puis ajouter une échéance (aucune réémission automatique).
- Envoi du PDF par e-mail, rappels de paiement ; suivi du remboursement d'une note de crédit ; facture rectificative.
- Mentions légales belges (communication structurée, coordonnées du vendeur, régimes de TVA particuliers) : à cadrer avec la comptabilité.
- Tests d'intégration sur PostgreSQL (non exécutés : pas de Docker) ; la migration `V1__init_billing.sql` n'a jamais tourné.
- Frontend : écrans livrés (`clinitrak-frontend/src/app/features/billing`), jamais compilés ni exécutés ; pas de téléchargement PDF, pas de recherche par client.
