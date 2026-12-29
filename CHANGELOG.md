# CliniTrak — Changelog

Toutes les modifications notables du projet sont documentées ici.
Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.0.0/).

---

## [Non publié] — Champs configurables JSON sur 15 objets

- feat(frontend): lot D — écrans de l'ancienne branche reportés sur le design system : administration des champs configurables (`/admin/personalization/fields`, module CUSTOM_FIELDS), champs dynamiques de l'étude et objets personnalisables de tous les modules ; facturation complète (liste, facture, détail, PDF, note de crédit, paramètres, profils d'export, destinations et envois planifiés) ; dossier CTC promoteur (`/ctc/sponsor-studies/new`, `:id`, export Excel), plan de facturation et avenant dans les contrats financiers ; médicaments (`/pharmacy/drugs`, création et fiche). Recette racine `e2e/` : sélecteurs adaptés (plan, facture manuelle, profils d'export, médicament), 57/57 passés. Lacunes du design system contournées : pas de tableau à édition en ligne (échéancier = grille de `gds-input`), pas de champ monétaire (`gds-input-number` à 2 décimales), `gds-date-picker` en lecture seule (champ `gds-input type=date` pour les échéances), pas d'aperçu PDF (téléchargement seul).

- test(frontend): lot C3 — recette Playwright racine (`e2e/`, 57 tests, pile Docker réelle) adaptée au design system : champs par libellé accessible, `gds-select`/`gds-date-picker`/`gds-input-number`, tuiles `radio`, modales `dialog`, tableaux `gds-table`, avertissement « pièces non transmises » vérifié à l'étape 4 du portail ; 39 passés, 18 échoués (écrans non reportés : champs configurables admin, dossier promoteur, plan/avenant de contrat, facturation, fiche médicament). Corrections applicatives : fiche étude figée au choix d'une date (nouvelle `Date` à chaque détection) et non chargée sur un 403 des patients, panneau des champs configurables retiré pour les rôles que l'API refuse (401 = déconnexion du secrétariat CE), `studyId` envoyé à la réception de stock, dates locales (plus de décalage UTC), nom d'utilisateur de repli dans le shell.

- chore(frontend): lot C2 — design system 0.8.2 (archive vendorisée, `toasts.warning` utilisé pour le préremplissage impossible et le type de document manquant) ; assistant du portail : avertissement visible à l'étape 4 et dans le récapitulatif que les pièces ne sont pas encore transmises (aucun endpoint d'envoi externe n'existe) ; suite Playwright (102 tests mockés) adaptée : la session factice porte la claim `modules`, le suivi lit `/exchange/requests`, l'assistant mocke les entités et utilise les tuiles `radio` ; 102/102 verts.

- feat(frontend): report sur la refonte Gilmotech (lot A) — design system 0.8.0 (archive vendorisée), thème `clinitrak.css` (menu bleu foncé, barre bleue, fond teinté, jetons `--gds-topbar-*`/`--gds-sidebar-*`) à la place du thème Gilmotech ; `MainLayoutComponent` bâti sur `gt-app-shell` et ses slots (logo, sélecteur de tenant, cloche) ; cloche de notifications en `gds-popover` (badge, 10 dernières, date relative en UTC, point non lu, tout marquer comme lu, voir tout, états vide/erreur, clic = lue + `targetUrl` interne), entrée « Notifications » retirée du menu ; flux temps réel par `fetch` avec `Authorization` (décodeur SSE maison, reconnexion progressive, sondage de repli 60 s) ; un événement de flux en texte brut (le serveur n'envoie parfois que le sujet) recharge la liste et le compteur, l'événement `CONNECTED` est ignoré ; intercepteur d'authentification qui laisse intactes les requêtes déjà authentifiées et `/v1/exchange/auth/**` ; rôle `CTC_COORDINATOR` (« Coordinateur d'études (terrain) »), `CTC_MANAGER` et `CE_MEMBER` dans `SystemRole`/`SYSTEM_ROLE_LABEL`, accès CTC/études/facturation, libellés français des statuts de stock, bouton « Activer » (CTC_MANAGER, CTC_COFI, CTC_COORDINATOR) sur `/ctc/financials` ; lien DataCollect (entrée de menu en pied de rail, nouvel onglet `noopener noreferrer`) et page `/admin/links`. Reste à reporter : écrans des demandes d'échange (propriétaire, avis, destinations) et administration des entités d'échange.

- feat(frontend): habillage « variante B » — menu latéral bleu foncé et barre du haut bleue, fond de contenu bleu très clair (cartes blanches bordées), sur le même gabarit (pleine hauteur, replié, tiroir mobile), focus clavier visible (anneau clair). Toutes les couleurs sont centralisées dans les variables `--shell-*` de `src/styles.css` (exposées en classes Tailwind `tw-*-shell-*`). Contrastes mesurés : texte du menu 7,5:1, survol 5,0:1, texte de la barre 6,5:1, texte secondaire 5,0:1 ; entrée active `#2A73C5` (4,8:1) au lieu de `#378ADD` (3,6:1, sous AA). Fond teinté appliqué aussi aux pages portail suivi, assistant et messagerie. Le tiroir mobile se ferme au passage en grand écran.

- feat(frontend): lien DataCollect configurable — entrée « DataCollect » du menu latéral (icône lien externe, nouvel onglet `noopener noreferrer`) visible seulement si l'adresse est renseignée (`GET /api/v1/tenant/links`, chargée une fois et mise en cache ; un échec ne casse pas le menu) ; page `/admin/links` (entrée de menu « Liens externes », ADMIN_TENANT/SUPER_ADMIN) pour enregistrer ou effacer l'adresse avec le message du serveur et mise à jour immédiate du menu.
- fix(frontend): flux de notifications temps réel — `EventSource` (qui ne peut pas envoyer `Authorization`, donc 401) remplacé par `fetch` en streaming avec `Authorization: Bearer` (jamais de jeton ni de `userId` dans l'URL), décodeur SSE maison, reconnexion avec attente progressive (1 s à 30 s), réouverture au rafraîchissement du jeton, rafraîchissement sur 401, fermeture à la déconnexion/destruction, sondage de secours de `/unread-count` toutes les 60 s tant que le flux est fermé. Clic sur une notification (cloche et page `/notifications`) : marquée lue et cible `targetUrl` ouverte par le routeur si elle commence par `/` (pas `//`). Types de notification du serveur ajoutés côté frontend ; dates serveur sans fuseau lues comme UTC.

- feat(auth,gateway): lien DataCollect configurable par établissement. `GET /api/v1/tenant/links` (tout utilisateur connecté du tenant) renvoie `{"dataCollectUrl": "<url>|null"}` et jamais un autre réglage ; `PUT /api/v1/tenant/links` (ADMIN_TENANT, SUPER_ADMIN) enregistre `{"dataCollectUrl": "<url>|null|\"\""}` (vide ou nul = pas de lien). Validation : https, ou http vers localhost seulement, 500 caractères au plus, ni identifiants, ni espace, ni `javascript:`/`data:`. Stocké dans `Tenant.settings` (jsonb déjà par tenant et en écriture corrigée, autres clés conservées, aucune table ni migration). Route `/api/v1/tenant/**` ajoutée à la passerelle (socle, aucune règle de module).
- feat(notification,batch): `NotificationResponse.targetUrl` (chemin interne commençant par `/`, jamais une URL absolue ni `//`), colonne nullable `target_url` (Liquibase V2) alimentée par `SendNotificationRequest.targetUrl` (validé par motif). Les quatre jobs de batch-service renseignent le chemin de leur écran (`/studies`, `/billing`, `/pharmacy`) ; les autres notifications (e-mails d'exchange-service, invitations d'auth-service) ne passent pas par notification-service. Flux SSE inchangé.
- feat(frontend): menu latéral clair (fond blanc, état actif bleu lisible, contrastes AA, variantes `dark:`), pleine hauteur d'écran (sticky 100vh, navigation à défilement interne, pied collé en bas), version repliée conservée, tiroir sur petit écran (bouton « menu » dans la barre du haut, fond, Échap) ; l'entrée « Notifications » quitte le menu (la route `/notifications` reste). La cloche de la barre du haut devient un panneau natif (sans PrimeNG) : badge exact de non lues (`/unread-count`), dernières notifications (titre, extrait, date relative, point non lu), clic = marquer lue + ouvrir `targetUrl` interne s'il existe, « Tout marquer comme lu », états vide et erreur, « Voir tout ». Constat : `NotificationResponse` du backend n'a pas de `targetUrl` : aucune cible n'est ouverte tant qu'il n'est pas ajouté.

- fix(frontend): `authInterceptor` ne modifie plus une requête qui porte déjà un en-tête `Authorization` (jeton externe du portail Exchange, auparavant écrasé par le jeton interne quand une session interne existait dans le même navigateur : « Impossible de charger vos demandes ») ni les appels publics `/exchange/auth/**` ; un 401 de ces requêtes ne lance ni refresh ni `logout()` interne. Tests Karma de l'intercepteur.

- fix(exchange): un jeton illisible, expiré ou signé avec une autre clé (par ex. un jeton interne présenté sur `GET /api/v1/exchange/requests`) répond désormais 401 ProblemDetail au lieu de 500 (`JwtException` traitée par `GlobalExceptionHandler`, ni jeton ni message de la bibliothèque journalisés ou renvoyés).
- test(e2e): scénarios I, J et K — `e2e/tests/09-circuit-ce-avis.spec.ts` (8 tests : demande CTC choisie par « Entité à contacter », prise en charge par CTC_MANAGER, « Transmettre au CE » + courriel, CE_SECRETARY en lecture seule qui rend un avis, courriel d'avis sans texte, vue du demandeur limitée à « Le comité d'éthique a rendu son avis », acceptation + étude liée, 403 d'avis pour CTC_MANAGER/CTC_COORDINATOR, avis immuables), `e2e/tests/10-demande-directe-ce.spec.ts` (6 tests : demande directe au comité, courriels de file sans titre, file commune, messagerie, avis + acceptation, CE_COORDINATOR oui / PHARMACIST 404, liaison à une étude existante) et `e2e/tests/11-entites-echange.spec.ts` (7 tests : création d'une entité par ADMIN_TENANT, choix dans le portail, file du rôle destinataire seul, CTC non désactivable, Pharmacie, Facturation, désactivation et disparition du portail, nettoyage final). `docs/RECETTE-FLUX.md` : étapes 10 à 12 et table de correspondance. Support : `submitRequestViaUi`/`loginPortal` (choix de l'entité par libellé), client API (avis, destinations, droits `canProcess`/`canOpine`/`canAssign`), MailHog décode les objets multi-mots RFC 2047 et les parties quoted-printable. Le scénario A2 suit le nouveau libellé du CTC (« Centre de recherche clinique (CTC) »).
- fix(frontend): le détail d'une demande d'échange n'affiche plus « Transmise par <nom> » quand le propriétaire a pris la demande en charge lui-même (le serveur enregistre alors l'auteur de la prise en charge comme auteur de l'attribution) ; spec ajoutée.

- feat(frontend): les actions du détail d'une demande d'échange suivent les droits calculés par le serveur (`canProcess`, `canOpine`, `canAssign` de `ExchangeRequestResponse`) au lieu des rôles : prise en charge/statut/liaison d'étude ← `canProcess`, « Rendre un avis » ← `canOpine`, « Attribuer à… »/« Transmettre au CE » ← `canAssign` ; « Créer l'étude » exige en plus un rôle CTC. Les rôles ne servent plus qu'à afficher la route et le menu. La demande est remplacée par la réponse de chaque action (qui porte les booléens). Un CE_SECRETARY est ainsi en lecture seule sur une demande CTC mais traite une demande du comité.

- feat(exchange): droits de l'appelant calculés côté serveur sur la vue interne de `ExchangeRequestResponse` (`GET /internal/requests`, statut, attribution, lien à une étude) : `canProcess` (prendre en charge, changer le statut, lier à une étude : accès complet ou rôle dans la file de la destination, demande non brouillon), `canOpine` (mêmes règles que `POST .../opinions`, demande visible et ni brouillon, ni acceptée, ni rejetée) et `canAssign` (CTC_MANAGER, CTC_COORDINATOR, SUPER_ADMIN, demande non brouillon). Toujours `false` en vue externe. Informatifs : chaque endpoint contrôle toujours les droits.
- feat(frontend): entités destinataires des demandes d'échange — assistant du portail avec « Entité à contacter » (liste de `GET /exchange/destinations`, libellé + description, CTC par défaut ; `destination` envoyé avec `targetModule` cohérent : CE pour le comité d'éthique, sinon CTC), `destinationLabel` dans le suivi du demandeur, colonne et filtre « Entité » dans la liste du personnel, entité dans le détail. `/exchange-requests` (route et menu) ouvert à tous les rôles de file (pharmacien, comptabilité, guichet, ARC, chef de projet, investigateur) ; actions masquées selon les droits : création d'étude réservée au CTC, attribution/transmission à CTC_MANAGER/CTC_COORDINATOR/SUPER_ADMIN, avis hors responsables CTC. Nouvel écran d'administration `/admin/exchange-destinations` (ADMIN_TENANT/SUPER_ADMIN, module EXCHANGE) : liste, création, modification (code immuable), activation/désactivation, CTC non désactivable, erreurs ProblemDetail affichées. Les rôles de file peuvent maintenant changer le statut, y compris CE_SECRETARY/CE_COORDINATOR (le détail ne les met plus en lecture seule).

- feat(auth): `GET /api/v1/users/assignable` (CTC_MANAGER, CTC_COORDINATOR, SUPER_ADMIN) : utilisateurs internes actifs du tenant courant, champs minimaux `id`, `displayName`, `role` (préfixe `ROLE_`), filtre facultatif `?role=` (avec ou sans `ROLE_`), tri par nom, 200 au plus ; route `/api/v1/users/**` ajoutée à la passerelle. Sert la liste « Attribuer à… » du module Échange.
- feat(exchange): destinations d'échange configurables par tenant. Table `exchange_destinations` (Liquibase V7 : code stable unique par tenant, libellé, description, `recipient_roles`, `active`, `sort_order`) qui remplace l'enum `destination` : le code est validé contre les destinations actives du tenant (CTC par défaut, CTC et ETHICS_COMMITTEE restent valides). Les quatre destinations par défaut (CTC → CTC_MANAGER + CTC_COORDINATOR, ETHICS_COMMITTEE → CE_SECRETARY + CE_COORDINATOR, PHARMACY → PHARMACIST, BILLING → CTC_COFI) sont créées au premier accès d'un tenant (idempotent, y compris tenant nouveau) et par la migration pour les tenants ayant déjà des demandes ; CTC et comité actifs, pharmacie et facturation inactives jusqu'à ce que l'administrateur les ouvre (la recette les active via `seed.sh`, idempotent). Droits génériques : tout rôle présent dans `recipient_roles` voit la file de la destination (demandes soumises), prend en charge, change le statut, écrit, rend des avis et lie à une étude (après acceptation) ; un rôle hors file ne voit que ce qui lui est attribué (lecture, messagerie, avis) ; CTC_MANAGER, CTC_COORDINATOR, CE_MEMBER et SUPER_ADMIN gardent l'accès à toutes les destinations ; la création d'étude reste réservée au CTC. API : `GET /api/v1/exchange/destinations` (actives, sans rôles internes) et `GET/POST/PUT /api/v1/exchange/admin/destinations[/{id}]` (ADMIN_TENANT, SUPER_ADMIN ; rôles validés, jamais SUPER_ADMIN ; CTC non désactivable ; pas de suppression). Les vues de demandes exposent `destination` (code) et `destinationLabel`. À la soumission, courriel asynchrone (lien et libellé de la destination seulement, sans doublon) à chaque utilisateur actif d'un rôle destinataire, pour toute destination y compris CTC.

- feat(frontend): avis officiels du comité d'éthique sur les demandes d'échange — section « Avis du comité » (historique : verdict en français, auteur, date, commentaire) et formulaire « Rendre un avis » (verdict + commentaire obligatoire de 4000 caractères au plus) réservé à CE_SECRETARY/CE_COORDINATOR/SUPER_ADMIN et masqué sur une demande brouillon, acceptée ou rejetée ; pastille « Avis » (dernier verdict + nombre) dans la liste du personnel ; bouton « Transmettre au CE » (CTC_MANAGER/CTC_COORDINATOR, même endpoint d'attribution, filtré sur CE_SECRETARY/CE_COORDINATOR) et mention « Transmise par … ». Portail externe : seul « Le comité d'éthique a rendu son avis » est affiché (jamais verdict ni texte). Le choix de `destination` n'est pas codé (lot suivant).

- feat(exchange): destination d'une demande (`destination` : `CTC` par défaut, `ETHICS_COMMITTEE`), choisie par le demandeur à la création (`POST /api/v1/exchange/requests`, champ facultatif), exposée dans les vues interne et externe, non modifiable (colonne `updatable = false`, aucun endpoint ne la change) ; migration `V6__destination.sql` (les demandes existantes restent `CTC`). Une demande `ETHICS_COMMITTEE` soumise forme la file commune du CE : `CE_SECRETARY` et `CE_COORDINATOR` la voient toute dans `GET /internal/requests`, la prennent en charge (qui les attribue), changent son statut (accepter, rejeter, demander des compléments), écrivent dans la messagerie, rendent des avis et la lient à une étude existante (`link-study`) sans créer d'étude ; pour une demande `CTC`, inchangé (le CE ne voit que ce qui lui est attribué : lecture, messagerie, avis ; statut et lien : 403). CTC_MANAGER, CTC_COORDINATOR et SUPER_ADMIN gardent lecture, messagerie et (ré)attribution. À la soumission d'une demande `ETHICS_COMMITTEE`, e-mail asynchrone (lien seul) aux `ROLE_CE_SECRETARY` actifs du tenant (via `service-recipients` d'auth-service) ; aucune notification CTC (aucun mécanisme existant). Les avis suivent la même visibilité. Constat : `targetModule` (CE/CTC, déjà obligatoire) recoupe `destination` sans la piloter ; la logique ne repose que sur `destination`.

- feat(exchange): avis officiels du comité d'éthique sur une demande transmise au CE (attribuée à un secrétaire ou coordinateur CE). Migration `V5__opinions.sql` : table `exchange_request_opinions` (en ajout seul, entité `@Immutable`, verdict `FAVORABLE`/`UNFAVORABLE`/`COMPLEMENT_REQUIRED`, motivation obligatoire de 4000 caractères au plus, auteur nommé par snapshot) et colonnes `assigned_by`/`assigned_by_name` sur les demandes (auteur de l'attribution, inscrit aussi par la prise en charge). `POST /api/v1/exchange/requests/{id}/opinions` : CE_SECRETARY/CE_COORDINATOR s'ils sont l'attribué (404 sinon) et SUPER_ADMIN ; 409 si la demande est en brouillon, acceptée ou rejetée ; 201. `GET /api/v1/exchange/requests/{id}/opinions` : CTC_MANAGER, CTC_COORDINATOR, SUPER_ADMIN (toute demande) et le CE attribué ; ordre chronologique. `ExchangeRequestResponse` : `assignedBy`, `assignedByName`, `latestOpinionVerdict`, `opinionsCount` (vue interne) et `committeeOpinionReceived` (seul indicateur de la vue externe : jamais le sens ni le texte, ni l'auteur de l'attribution). L'auteur de l'attribution reçoit un courriel asynchrone avec lien seul à la création d'un avis (sauf s'il en est l'auteur). Le texte d'un avis n'est jamais journalisé. Tests unitaires sans base ni SMTP.

- test(e2e): scénario H `e2e/tests/08-coordinateur-attribution.spec.ts` (9 tests) — demande NEW_STUDY déposée par le portail, prise en charge par `CTC_COORDINATOR` (propriétaire, « Mes demandes »), attribution à `CE_SECRETARY` par « Attribuer à… » (option choisie par identifiant malgré les doublons de comptes de dev) avec courriel MailHog, comité en lecture seule (messagerie possible, demandes d'autrui invisibles), « Votre interlocuteur » côté demandeur, acceptation, étude liée, contrat financier activé par « Activer », facture manuelle, puis 403 API (`DELETE` de contrat par `CTC_COORDINATOR`, changement de statut de demande par `CE_SECRETARY`). Helpers `portalAccount` et `submitNewStudyRequestViaUi` dans `e2e/support/flows.ts`, clé `coordination` de l'état partagé. `docs/RECETTE-FLUX.md` : étape 9 et table des scénarios (C2.4 corrigée : bouton « Activer »). Suite complète : 36 passés.
- feat(frontend): facturation alignée sur le serveur — `BILLING_MANAGER_ROLES`, `canCreateInvoice`, tuile Facturation du tableau de bord et menu incluent `CTC_MANAGER`, `CTC_COORDINATOR`, `CTC_COFI`, `CTC_PM`, `ADMIN_TENANT`, `SUPER_ADMIN` (pharmacien et comité d'éthique : comportement inchangé, brouillons seulement).
- feat(frontend): propriétaire des demandes d'échange — colonne « Propriétaire » et filtre « Mes demandes » (liste du personnel), propriétaire et action « Attribuer à… » (`PUT /api/v1/exchange/requests/{id}/assignee`, CTC_MANAGER/CTC_COORDINATOR/SUPER_ADMIN) dans le détail, « Votre interlocuteur : <nom> » avec lien vers la messagerie côté portail externe. `CE_SECRETARY`/`CE_COORDINATOR` accèdent à `/exchange-requests` en lecture seule (messagerie seulement : pas de changement de statut, de liaison d'étude ni de champs configurables éditables). L'attribution choisit l'utilisateur dans une liste filtrable alimentée par `GET /api/v1/users/assignable` (personnel CTC et comité d'éthique, sans super administrateur, libellés français des rôles).

- feat(auth,ctc,study,billing,document,exchange): nouveau rôle système `CTC_COORDINATOR` (`ROLE_CTC_COORDINATOR`, coordinateur de terrain du CTC), migration `auth-service` `V8__ctc_coordinator_role.sql` (rôle global donc valable pour tous les tenants existants, plus permissions STUDY/CTC/BILLING/DOC de lecture-création ; idempotente). Périmètre de `CTC_MANAGER` **sans administration** : mêmes droits que le responsable sur les demandes d'échange internes (statut, lien à une étude, messagerie, attribution), les études (création, statuts, contacts, soumissions), le dossier promoteur et les endpoints `/ctc` (dashboard, qualité, visites, statistiques, desk), les contrats financiers (création, modification, plan, avenant, statut) et les factures ; **exclus** : les `DELETE` d'ctc-service (contrat, visite, événement qualité, demande statistique) et l'assignation d'une demande du desk (`PATCH /desk-requests/{id}/assign`). Rôles d'écriture des champs configurables (`application.yml` de study, ctc, billing, document, exchange) alignés.
- feat(ctc,billing): activation d'un contrat financier (`PATCH /api/v1/ctc/financial-contracts/{id}/status`) ouverte à `CTC_MANAGER`, `CTC_COORDINATOR` et `CTC_COFI` (ce dernier : statut `ACTIVE` uniquement, les autres statuts restent à CTC_MANAGER/CTC_COORDINATOR). `CTC_MANAGER` et `CTC_COORDINATOR` accèdent à la facturation : toutes les routes de `/api/v1/billing/invoices` (liste, création manuelle, modification, émission, paiement, annulation, notes de crédit, PDF, export comptable, échéances) et la lecture des paramètres de facturation ; ils sont traités comme rôles financiers (non restreints à leurs brouillons). Restent réservés aux rôles financiers/admin : paramètres en écriture, profils/destinations/planifications d'export.
- feat(exchange): propriétaire d'une demande d'échange — colonnes `assigned_to` (UUID, nullable) et `assigned_to_name` (migration `V4__assignee.sql`), exposés par `assignedTo` et `assignedToName` dans `ExchangeRequestResponse` (le demandeur externe ne reçoit que `assignedToName`, jamais l'identifiant ni l'e-mail internes). « Prendre en charge » (`PATCH /internal/requests/{id}/status` vers `UNDER_REVIEW`, depuis `SUBMITTED`) inscrit l'appelant ; nouveau `PUT /api/v1/exchange/requests/{id}/assignee` (`{"userId": "<uuid>"}`, `CTC_MANAGER`/`CTC_COORDINATOR`/`SUPER_ADMIN`) qui valide l'utilisateur auprès d'auth-service (nouveau `POST /internal/v1/service-user`, interne, actif et du même tenant) et envoie un courriel asynchrone minimal (lien seul, aucun titre ni donnée du demandeur) à l'attribué s'il n'est pas l'appelant. `CE_SECRETARY` et `CE_COORDINATOR` accèdent à `GET /internal/requests` (filtrée sur leurs demandes) et à la messagerie interne des demandes qui leur sont attribuées (404 sinon) ; ni statut, ni lien à une étude, ni attribution. Compatibilité : champs ajoutés en fin de DTO, anciennes signatures conservées. Tests unitaires sans base ni SMTP.
- fix(auth,admin): `Tenant.settings` et `AdminTenant.configuration` (String sur colonne `jsonb`) sont écrits avec `@ColumnTransformer(write = "?::jsonb")` (même correctif que `SponsorCUSLStudy.milestones`) ; deux tests `@DataJpaTest` Testcontainers (PostgreSQL 16) prouvent l'écriture réelle. Dépendance de test `spring-boot-starter-data-jpa-test` ajoutée à auth et admin. Testcontainers 1.21.3 exige `-DargLine=-Dapi.version=1.44` avec Docker 29 ; les tests Docker déjà présents (`StudyRepositoryTest`, `QualityEventRepositoryTest`, `DocumentServiceIntegrationTest`, `AdminControllerTest`) échouent pour des raisons sans rapport (bean `auditorProvider` absent, `created_at` nul, 403 au lieu de 401).
- chore(devops): `scripts/dev/seed.sh` crée le compte `ctc_coordinator@saintluc.clinitrak.local` et renseigne les paramètres de facturation du tenant (mêmes valeurs que e2e C3.1, rôle à prévenir `ROLE_CTC_COFI`, sans écraser une valeur existante) ; `e2e/support/roles.ts` connaît `CTC_COORDINATOR`.

- feat(frontend): nouveau rôle système `CTC_COORDINATOR` (`ROLE_CTC_COORDINATOR`, « Coordinateur d'études (terrain) », table `SYSTEM_ROLE_LABEL`) accepté partout où `CTC_MANAGER` donne accès : routes `/ctc`, `/billing`, `/exchange-requests`, menu CTC, tuile CTC du tableau de bord, création/modification des études, dossier promoteur (création, export). `CTC_MANAGER` obtient en plus `/billing` (garde et menu) et la tuile CTC. **Le serveur reste juge** : les `@PreAuthorize` d'ctc-service n'ont pas été modifiés par ce lot (lecture seule).
- feat(frontend): bouton « Activer » (avec confirmation et affichage du `detail` ProblemDetail) sur les contrats financiers en brouillon (`/ctc/financials`), visible pour `CTC_MANAGER`, `CTC_COFI` et `CTC_COORDINATOR` ; appelle `PATCH /api/v1/ctc/financial-contracts/{id}/status`. Constat : ce endpoint n'autorise aujourd'hui que `ROLE_CTC_MANAGER`, donc CTC_COFI et CTC_COORDINATOR recevront 403 tant que le backend n'est pas élargi. e2e C2.4 utilise le bouton au lieu de l'API.
- fix(frontend): « Changer le statut du stock » affiche des libellés français (`STOCK_STATUS_LABEL`) au lieu des codes ; valeurs envoyées inchangées. Spec `InvoiceDetailComponent` corrigée (mock de `paramMap`).

- fix(backend): échecs de démarrage réel (jamais vus par les tests unitaires) — `spring-boot-restclient` ajouté à ctc/admin/billing (Spring Boot 4 : `RestClient.Builder` n'est plus auto-configuré sans lui) ; `TenantModuleDirectory` (exchange) : `@Autowired` sur le constructeur Spring (deux constructeurs, pas de constructeur par défaut) ; pools Hikari de dev ramenés à 5 (`DB_POOL_SIZE`) car 11 services × 10 dépassaient `max_connections=100` de PostgreSQL (« too many clients ») ; ctc : dépendance Redis inutilisée retirée (indicateur de santé Redis DOWN, donc conteneur unhealthy) ; test `ApplicationContextRunner` de l'auto-configuration `custom-fields` avec DataSource H2 réel.
- feat(study): le responsable CTC (`ROLE_CTC_MANAGER`) peut créer, modifier et soumettre les études, aligné sur `CTC_PM` : `POST /api/v1/studies`, `PUT /{id}`, `PATCH /{id}/status`, `POST /{id}/statuses`, `POST /{id}/contacts`, `DELETE /{id}/contacts/{contactId}`, `POST /{id}/submissions` ; rôle d'écriture des champs configurables `STUDY` ajouté. Inchangés : suppression d'étude, patients (lecture/écriture), lectures (déjà ouvertes à tout utilisateur authentifié). Tests MockMvc sans base ; `StudyRepositoryTest` (Docker) non exécuté.
- fix(devops): ports publiés configurables et sans collision pour l'environnement de dev — `docker-compose.yml` accepte `MAILHOG_SMTP_PORT`, `MAILHOG_UI_PORT`, `GATEWAY_PORT`, `AUTH_PORT`... (défauts inchangés), la surcharge dev publie par défaut 15432 (PostgreSQL), 16379 (Redis), 19000/19001 (MinIO), 11025/18025 (MailHog), 18080 (gateway), 18081-18091 (services) ; scripts/dev, seed, `dev-accounts.json` et un fichier proxy Angular généré suivent ces variables. Ports internes inchangés.
- feat(frontend): écran du personnel pour traiter les demandes d'échange externes — `/exchange-requests` (menu « Demandes d'échange », module EXCHANGE, rôles `CTC_MANAGER`/`CE_MEMBER`/`SUPER_ADMIN`) : liste filtrable (statut, type, module cible, texte, compteur « À traiter »), détail `/exchange-requests/:id` (données, documents listés, messagerie, champs configurables `EXCHANGE_REQUEST`, actions Prendre en charge / Demander des informations / Accepter / Rejeter avec confirmation et texte obligatoire, étude liée, « Créer l'étude » via `/studies/new?fromRequest=<id>` avec liaison automatique, « Lier à une étude existante »). Ajout de `ROLE_CE_MEMBER` à `SystemRole`. Lacunes serveur : pas de lecture unitaire ni de filtre/pagination, pas de téléchargement de document, pas de motif avec le statut (transmis par la messagerie), pas d'historique ni de référence ni d'organisation du demandeur. Jamais vu dans un navigateur ; tests Karma et build de développement.
- feat(frontend): `CTC_MANAGER` rejoint `CTC_PM`/`CTC_CRA` pour créer et modifier une étude (bouton « Nouvelle étude », modifier, statut, contacts, soumissions) afin que la même personne accepte une demande d'échange, crée l'étude et la lie (`/studies/new?fromRequest=`). `/studies` et son menu n'ont aucun garde de rôle (module CTC seulement) : inchangés. Specs : bouton visible pour CTC_MANAGER, absent pour PHARMACIST.
- fix(frontend): `CTC_MANAGER` peut accéder à `/ctc` et à son entrée de menu (rôle autorisé par tous les contrôleurs d'ctc-service, absent des gardes).

- fix(frontend): portail externe Exchange — nouvelle page publique `/exchange/verify?token=` (appelle `GET /auth/verify/{token}` ; succès avec bouton « Se connecter », échec jeton invalide/expiré/déjà utilisé, jeton absent, renvoi via `POST /auth/resend-verification`), ancien appel `auth/verify-email` supprimé, message post-inscription « Un e-mail de vérification vous a été envoyé » ; le suivi des demandes appelle `GET /requests` (et non `/requests/my`, inexistant) et affiche une erreur de chargement. Specs Karma ajoutées ; **non vérifié** : parcours réel contre le backend.
- feat(exchange): envoi du courriel de vérification des comptes externes (JavaMail, texte + HTML échappé en français) après validation de l'inscription, de façon asynchrone et sans jamais faire échouer l'inscription ni journaliser le jeton ; lien `<EXCHANGE_PORTAL_URL>/exchange/verify?token=…`. Jeton valable 24 h (`EXCHANGE_VERIFICATION_TTL`) et à usage unique ; migration `V3__email_verification_expiry.sql` (colonne `email_verification_expires_at`, les anciens jetons sont considérés expirés). Nouveau `POST /api/v1/exchange/auth/resend-verification` (202 neutre, nouveau jeton, un envoi par adresse et par minute). Configuration `MAIL_HOST`/`MAIL_PORT`/`EXCHANGE_PORTAL_URL`/`EXCHANGE_MAIL_FROM`. Tests unitaires sans base ni SMTP ; **aucun SMTP réel ni migration exécutés**.
- fix(devops): `docker-compose.yml` corrigé à la source — builds via `deploy/Dockerfile`, healthchecks `wget` (MinIO : repli HTTP), gateway (mot de passe Redis, ports study/ethics 8082/8083 par variables, défauts de production inchangés), auth (amorçage SUPER_ADMIN, mode/licence, clients de service, URL de notification), URL d'auth/billing/notification pour exchange, batch, admin, ctc, Redis sans `--requirepass` vide, secrets JWT en Base64 valide (`.env.example` aussi, `MAIL_HOST=mailhog`), document-service après MinIO sain. `docker-compose.dev.yml` réduit au propre au dev. **Non exécuté faute de Docker.** Constat : exchange-service n'envoie pas l'e-mail de vérification (TODO dans `ExternalUserService`) et `.github/workflows/docker-build.yml` utilise encore les Dockerfiles par service cassés.
- chore(devops): environnement de développement local en une commande — `scripts/dev/` (`up.sh` pile complète ou `--infra-only`, `seed.sh` idempotent via l'API réelle : modules du tenant `saintluc` + un compte par rôle de la recette, `down.sh [--reset]`, `logs.sh`, `status.sh`, `frontend.sh`, `host-env.sh`), surcharge `docker-compose.dev.yml` (build via `deploy/Dockerfile`, healthchecks `wget`, amorçage SUPER_ADMIN, clients de service, ports sur 127.0.0.1, heap plafonné), modèle `.env.dev.example` (secrets générés, jamais committés), fichiers `scripts/dev/.generated/dev-accounts.{json,env}` pour Playwright, guide `docs/deployment/dev-local.md`. `docker-compose.yml` inchangé : huit écarts relevés et listés dans le guide. **Non exécuté faute de Docker** : build des images, démarrage de la pile, healthchecks ; seed testé seulement contre une API simulée.

- fix(exchange): les demandes d'échange (et leurs messages/documents) sont désormais rattachées à l'**UUID** canonique du tenant, résolu depuis le slug de `X-Tenant-ID` (400 absent, 404 inconnu, 503 annuaire indisponible, jamais de repli sur le slug), et retrouvées par `GET /internal/requests` et `custom-values`. Lecture externe/interne tolérante `tenant_id IN (UUID, slug)` pour les anciennes lignes ; **touche des données existantes** : les lignes déjà stockées sous un slug doivent être rattachées par `POST /api/v1/exchange/admin/tenant-reattachment` (`ADMIN_TENANT`/`SUPER_ADMIN`, tenant du jeton, idempotent), aucune migration SQL. Rôles d'écriture des champs `EXCHANGE_REQUEST` vérifiés identiques aux endpoints internes (`CTC_MANAGER`, `CE_MEMBER`) par un test ; `CE_SECRETARY`/`CE_COORDINATOR` n'ont pas accès à ces endpoints (décision métier ouverte). Tests unitaires sans base ; requêtes JPQL de rattachement non exécutées sur une vraie base.

- feat(billing): champs configurables imprimables (`printable`, jamais sensibles) de la facture dans un bloc distinct « Informations complémentaires » du PDF (échappé, retours à la ligne, mots longs coupés, absent sans champ), lus à chaque génération (PDF jamais stocké) ; les mentions légales ne changent pas. Aucun e-mail de facturation ne concerne une seule facture : rien ajouté aux e-mails agrégés. `PrintableField` formate les dates en `jj/MM/aaaa`. Tests unitaires, aucune base ni SMTP.

- feat(custom-fields): la bibliothèque livre ses migrations : `db/changelog/custom-fields/field_definitions.sql` (formatted SQL, `IF NOT EXISTS`) incluse par les masters de study, ctc, pharmacy, ethics, billing, document et exchange à la place des copies du DDL (aucune de ces migrations n'était sur `main` ni déployée ; les fichiers par service ne gardent que `ALTER TABLE … ADD COLUMN IF NOT EXISTS custom_fields` + index GIN). Une base de développement déjà migrée doit être recréée (checksums modifiés). Test de conformité : le master du service inclut le changelog de la bibliothèque. **Non exécuté** : Liquibase sur PostgreSQL.
- feat(custom-fields): drapeau « imprimable » (`printable`, défaut faux, décision D5) sur les définitions : colonne et changeset d'ajout idempotent, DTO, dépôt JDBC, 400 si cumulé avec `sensitive` ; `CustomValuesService.printableFields(type, id)` / `CustomFields.printable(...)` renvoient `List<PrintableField(label, value)>` (Oui/Non, listes jointes par `, `, nombres sans notation scientifique). PDF de facture et e-mails non encore branchés.

- feat(exchange): champs configurables sur les demandes d'échange (`EXCHANGE_REQUEST`, décisions D1/D8), internes et externes. Migration `V2__custom_fields.sql` (`field_definitions` + `custom_fields` JSONB + index GIN), `clinitrak.fields` (API générique interne `/api/v1/exchange/field-definitions` et `custom-values`, fermée aux externes), `customFields` dans la création et les réponses de demande, contrôleur externe `GET /requests/custom-field-definitions` et `GET|PUT /requests/{id}/custom-values` (propriétaire seulement, brouillon ou complément demandé). Un externe ne voit/écrit que les champs dont `readRoles`/`writeRoles` contiennent explicitement son rôle `ROLE_EXTERNAL_*` (liste vide = aucun externe), jamais un champ sensible. Tests : conformité, unitaires (isolation propriétaire/tenant, invisible par défaut, ouvert explicitement, sensible jamais exposé), garde-fous de sécurité, cas passerelle. **Non exécuté** : migration/JSONB sur PostgreSQL, contexte Spring complet, chaîne de sécurité réelle. Limite : les demandes créées par un externe sont stockées sous le slug du tenant, que l'API interne (UUID) ne retrouve pas (point ouvert existant).

- study-service : `GET /api/v1/studies/export` (export Excel .xlsx, colonnes natives + un colonne par champ configurable actif/non système/lisible, 10 000 lignes max, formules neutralisées) et filtre `customKey`/`customValue` sur la liste et l'export (404 si champ illisible, 400 si incomplet ou plus de 5000 études retenues). Dépendance `poi-ooxml` 5.2.5. Tests unitaires/MockMvc + relecture du .xlsx ; SQL de recherche jamais exécuté (pas de Docker).

- Objets principaux `ETHICS_REVIEW`, `DRUG`, `STUDY`, `CTC_STUDY` branchés sur `custom-values` (tables `ethics_reviews`, `pharmacy_drugs`, `clinical_studies`, `ctc_sponsor_studies` ; rôles d'écriture alignés sur les `@PreAuthorize`) : leurs valeurs sont modifiables après création. Gardes : avis CE `decision=PENDING|MORE_INFO_REQUESTED`, étude hors CLOSED/WITHDRAWN. Tests `CustomValuesConfigTest` (4 services). SQL non exécuté.
- `custom-fields` : API générique `GET/PUT /api/v1/<module>/custom-values/{type}/{id}` pilotée par la configuration (`clinitrak.fields.tables`, `write-roles`, `write-guards`), sans code par objet ; tenant, garde d'état, verrou de version, rôles par champ.
- Migrations `custom_fields` JSONB + index GIN : billing V10 (+ `field_definitions`), ctc V4, pharmacy V5, ethics V7, study V3, document V3 (+ `field_definitions`). **Jamais exécutées sur une vraie base.**
- Passerelle : règle `/api/v1/*/custom-values/**` (écriture = option `CUSTOM_FIELDS`).
- Frontend : `CustomValuesApiService`, `app-custom-values-panel`, déclarations de 15 types ; saisie livrée sur le détail de facture (brouillon).
- Décision : stockage JSON partout, pas de lecture directe de la base par les hôpitaux.
- `custom-fields` : `sensitive` honoré (lecture/écriture réservées à ADMIN_TENANT, SUPER_ADMIN ou rôles explicites) ; recherche `GET …/custom-values/{type}/search?key=&value=&page=&size=` (JSONB `->>`, paramétrée, 100 max) ; `CustomValuesService.valuesFor` pour ajouter des colonnes aux exports (non branché). Tests unitaires ; SQL jamais exécuté.

- feat(export): exports Excel (.xlsx) `GET /api/v1/ethics/reviews/export` (avis du comité, `ETHICS_REVIEW`) et `GET /api/v1/ctc/sponsor-studies/export` (dossiers CTC, `CTC_STUDY`) avec une colonne par champ configurable actif, non système et lisible (ordre `displayOrder`, un `valuesFor` par tranche de 5000, formules neutralisées, plafond 10 000 lignes → 400) ; dépendance `poi-ooxml` 5.2.5 ajoutée aux deux services. Tests unitaires relisant le .xlsx, aucune base exécutée.

- `billing` : colonnes « champ personnalisé » (`custom:<clé>`, champs INVOICE) dans les profils d'export : validation contre une définition active lisible (400 sinon), un seul appel groupé `valuesFor` par export, cellule vide si absent, filtrage par rôles de l'appelant, champs `sensitive` jamais exportés dans les envois sortants (webhook/planifiés). Tests unitaires, aucune base exécutée.

- test(custom-fields): test de conformité réutilisable `CustomFieldsConformanceTest` (jar de tests `custom-fields`, version sans base) exécuté pour billing, ethics, pharmacy, study, ctc et document ; tests d'intégration PostgreSQL `AbstractJdbcStoresIntegrationTest` (billing, study ; Testcontainers `disabledWithoutDocker`, **non exécutés faute de Docker**) ; revue sécurité (aucun log/audit des valeurs, aucun `[innerHTML]`) ; limites ajoutées : 100 clés par écriture, texte 10 000 caractères max, 100 valeurs multiples, 100 champs actifs par type, libellé 150 / aide 500 / choix 100 ; documentation : checklist « terminé pour un module » et procédure de désabonnement.

## [Unreleased]

### Refonte de l'interface avec `@gilmotech/design-system` 0.7.0 (branche `feat/design-gilmotech`)

**Agents impliqués** : redesign-coordinator, frontend, design-system, tests

#### Lot 1 — Socle (shell, thème clair/sombre)

- `MainLayoutComponent` bâti sur `gds-shell` / `gds-topbar` / `gds-sidebar` : navigation filtrée par rôles (mêmes routes et mêmes rôles qu'avant), tenant switcher SUPER_ADMIN, notifications, bascule clair/sombre, menu du compte (déconnexion). `app-sidebar` et `app-topbar` supprimés.
- `provideGilmotech({ language: 'fr' })` dans `app.config.ts` (textes français, thème appliqué dès le premier écran).
- Panneau de notifications dans un `gds-drawer` ; `OfflineBanner`, `Forbidden`, `StudyStatusBadge` migrés (plus de PrimeNG) ; icônes de notification en `GdsIconName` et couleurs en jetons du thème.
- `styles.css` : fond et texte de la page pilotés par les jetons du thème (le mode sombre fonctionne).
- Playwright (`@playwright/test`, Chrome système) : configuration, session et API mockées (`e2e/support.ts`), test du shell en clair et en sombre.

#### Lot 2 — Connexion et portail externe

- Login, connexion Exchange, inscription externe et page d'accueil Exchange migrés (`gt-auth-card`, `gds-input`, `gt-password-field`, `gt-alert`). Écrans MFA, reset et compte : inexistants dans l'application, non créés. Lien « Mot de passe oublié » (mort) et panneau d'habillage split-screen supprimés.

#### Lot 3 — Écrans simples

- Tableau de bord (`gds-kpi`, `gds-card`, `gt-alert`, timeline Tailwind), notifications, facturation, administration (système, tenants, configuration, utilisateurs, journal d'audit) et documents (`gds-table` lazy, `gds-file-drop`, `gt-confirm-dialog`) migrés ; toasts via `GdsToastService`.

#### Lot 4 — Listes et tableaux

- Études, éthique (tableau de bord, avis, calendrier en `gds-event-calendar`, réunions, rapports annuels, correspondances), CTC (tableaux de bord, guichet, financier, chronologie, plan de monitoring, qualité, promoteur, détail d'étude), pharmacie (tableau de bord, stocks, péremptions, rapport) et échanges (suivi, messagerie) en `gds-table`, `gds-badge`, `gds-kpi`, `gds-severity`, graphiques `gds-*-chart` (Chart.js retiré du financier).
- Les maps `*_SEVERITY` des modèles renvoient des variantes de `gds-badge` (`BadgeSeverity`).

#### Lot 5 — Formulaires lourds

- Formulaire et détail d'étude, avis éthique, réception de stock, dispensation, levée d'aveugle (modale persistante + case de confirmation), demande de statistiques, assistant de demande Exchange : `gds-input`, `gds-select`, `gds-date-picker`, `gds-modal`, indicateurs d'étapes Tailwind (pas de stepper dans le design system). Logique de formulaires inchangée.

#### Lot 6 — Retrait de PrimeNG

- Suppression de `primeng`, `primeflex`, `primeicons`, `@fullcalendar/*` et `chart.js` (plus aucune référence dans `src`), des surcharges PrimeNG de `styles.css` et des hôtes `p-toast` / `p-confirmDialog` du layout. `npm ci` fonctionne sans `--legacy-peer-deps`.
- Locale `fr` enregistrée (pipes `date`, `number`, `currency` en français). Seuil d'alerte du bundle initial porté à 800 kB (design system inclus).

#### Lot 7 — Tests

- Karma (Chrome headless, `karma.conf.js`, `tsconfig.spec.json`) : store d'authentification, `roleGuard`, badge de statut d'étude.
- Playwright : 102 parcours/écrans en thème clair et sombre (shell, connexion, dashboard, administration, documents, études, éthique, CTC, pharmacie, échanges), API mockée. Lancer : `npm run e2e` (démarre `ng serve` sur le port 4300).

#### Report de l'espace échanges sur la refonte (lot B, base Angular 22 / design system 0.8.0)

- Personnel : `/exchange-requests` (liste `gds-table` avec colonnes Entité, Propriétaire, Avis, filtre par entité, « Mes demandes », recherche) et `/exchange-requests/:id` (messagerie, « Prendre en charge », « Attribuer à… » et « Transmettre au CE » dans une `gds-modal` avec liste filtrable `GET /users/assignable`, « Transmise par », avis du comité, « Créer l'étude » avec préremplissage `?fromRequest=` et liaison automatique, « Lier à une étude existante », champs configurables). Les boutons suivent uniquement `canProcess` / `canOpine` / `canAssign`.
- Portail externe : assistant en `gds-stepper`, « Entité à contacter » (`GET /exchange/destinations`, `destination` et `targetModule` cohérents), types de demande en `gds-option-tiles variant="text"`, documents en `gds-file-drop queue`, suivi en `gds-timeline` (entité, « Votre interlocuteur », « Le comité d'éthique a rendu son avis » sans verdict ni texte), champs configurables du portail, page `/exchange/verify` (vérification de l'e-mail et renvoi).
- Administration : `/admin/exchange-destinations` (liste, création, modification, activation ; CTC non désactivable).
- Habilitations par module : `ModuleCode`, `hasModule`, `moduleGuard`, entrées de menu filtrées sur la claim `modules` pour l'échange.
- Champs configurables : socle `core/custom-fields`, `dynamic-fields` et `custom-values-panel` réécrits en `gds-*`.
- Correctif : le prénom et le nom ne se perdent plus au rechargement de la page (le jeton ne les porte pas : identité mémorisée à la connexion, relue seulement si elle correspond au jeton).
- Karma : 142 tests (specs de l'ancienne branche portés et adaptés aux composants `gds-*` et aux fenêtres en surcouche).

#### Lot C1 : design system 0.8.1 et modules vendables

- Design system 0.8.1 : DataCollect devient une entrée de navigation avec `href` (nouvel onglet, `noopener noreferrer`, visible seulement si l'adresse est renseignée) ; activation « le plus spécifique gagne » (« Administration » n'est plus allumée avec ses sous-pages), option `exact`.
- Toutes les entrées du menu et les tuiles du tableau de bord sont filtrées par module souscrit (claim `modules`), et les routes études, éthique, CTC (+ sous-modules CTC_MONITORING, CTC_FINANCE, CTC_QUALITY, CTC_STATISTICS, CTC_TRIALDESK), pharmacie, facturation, documents et échanges sont protégées par `moduleGuard`. Un module absent redirige vers `/forbidden?module=…` qui nomme le module.
- Specs : filtrage du menu, `moduleGuard`, page d'accès refusé, couverture des routes, tuiles du tableau de bord, libellés de stock (160 tests).

### Added
- feat(auth): catalogue de modules vendables à deux niveaux (`CTC` = Clinical Trial Center, qui absorbe STUDY, avec sous-modules `CTC_PATIENTS/MONITORING/QUALITY/FINANCE/STATISTICS/TRIALDESK` ; `ETHICS`, `PHARMACY`, `EXCHANGE`, `DOCUMENT`, `BILLING`) et droits par tenant — migration `V3__modules.sql` (`modules` avec `parent_code`, `tenant_modules`, saintluc = tout activé ; un sous-module exige son parent effectif), `ModuleEntitlementService`, API `/api/v1/modules`, `/api/v1/modules/me`, `/api/v1/tenants/{id}/modules[/{code}]` (PUT réservé SUPER_ADMIN), claim JWT `modules` recalculée au login et au refresh. Voir `docs/api/modules.md`
- test(auth): 24 tests (service, contrôleur MockMvc, JwtService, refresh)

- feat(gateway): contrôle d'accès aux modules vendables (`ModuleAccessFilter`, règles chemin → module, 403 `module-not-licensed`, header `X-User-Modules`), routes `/api/v1/modules/**` et `/api/v1/tenants/**` vers auth-service, 9 tests
- feat(ethics): découplage de study-service — `StudyInfoResolver` (mode intégré si le module CTC est dans la claim JWT `modules`, mode autonome avec `studyInfo` saisi à la main sinon, repli manuel si study-service est en panne), `ModuleContext`, 4 tests
- feat(ethics,pharmacy): référentiel d'études local (`ethics_studies` V3, `pharmacy_studies` V2) et API `/api/v1/{ethics,pharmacy}/studies` ; sans module CTC, avis/rapports/ordre du jour (ethics) et médicaments/dispensations (pharmacy) exigent une étude connue ; avec CTC, copie locale (ethics) mise à jour à chaque lecture et utilisée si study-service est en panne ; claim `modules` lue par les filtres JWT
- refactor(pharmacy): suppression du `StudyServiceClient` Feign jamais utilisé et de sa configuration
- feat(auth): gestion des tenants (`POST/GET /api/v1/tenants`, SUPER_ADMIN) avec modules initiaux — auth-service devient propriétaire unique des tenants et modules
- refactor(admin): admin-service délègue la création de tenant et la lecture des modules à auth-service (`AuthServiceClient`), `admin_tenants.auth_tenant_id` (V2), enum `ModuleType` et table `admin_tenant_active_modules` supprimés, `activeModules` = codes du catalogue, `authTenantId` exposé
- feat(auth,gateway): chantier 6 — mode `SAAS`/`ON_PREMISE`, licence signée Ed25519 (`LicenseService`, `GET/POST /api/v1/license`), source de droits `EntitlementSource`, grâce 30 j + lecture seule 60 j (claim `readOnly`, 403 `license-read-only` aux écritures au gateway), outil d'émission `scripts/license/LicenseTool.java`
- chore(batch): jobs planifiés désactivés par défaut (`clinitrak.batch.jobs.*`, variables `BATCH_JOB_*`) — ce sont des maquettes sans tenant ni destinataires réels ; audit des pré-requis du chantier 6 (voir `docs/architecture/chantier-6-deploiement-licence.md` §7)
- feat(auth,batch,pharmacy,notification): authentification service à service par JWT de service (`/internal/v1/service-token`, clients BCrypt, 5 min, un tenant, rôles limités) ; rapport hebdomadaire du batch réel par tenant PHARMACY avec vrais destinataires
- feat(exchange): `ExchangeModuleFilter` impose le module EXCHANGE (claim `modules` des jetons internes, annuaire d'auth-service par jeton de service pour les externes, fail closed)
- feat(auth,admin,notification): invitation réelle des utilisateurs — table `invitations` (V4), lien à usage unique de 7 jours (hash SHA-256), email `USER_INVITED`, acceptation publique `POST /api/v1/auth/invitations/accept` ; admin-service délègue
- feat(deploy): bundles docker compose par profils (`deploy/`), Dockerfile unique à contexte racine, `check-bundles.py`
- feat(deploy): installateur, sauvegarde, restauration, mise à jour avec retour arrière, bundle de support (`deploy/*.sh`)
- feat(auth): tenant fixe en installation locale (`X-Tenant-ID` facultatif, tenant étranger refusé) ; amorçage du premier SUPER_ADMIN par variables d'environnement
- feat(security): JWT signés en EdDSA (Ed25519) par auth-service ; tous les autres services (gateway, study, ethics, ctc, pharmacy, exchange, document, notification, batch, admin) ne détiennent que la clé publique `JWT_PUBLIC_KEY`, sans repli HMAC quand elle est fournie
- fix(ctc): le tableau de bord CTC n'agrège plus que les sous-modules souscrits (fuite de compteurs et de demandes trial desk vers un tenant sans le sous-module)
- feat(ctc): modification (PUT), changement de statut (PATCH `/{id}/status`) et suppression logique des visites de monitoring, contrats financiers, événements qualité et demandes statistiques ; statut terminal définitif (409), dates de clôture/livraison renseignées automatiquement
- fix(ethics): numéro CE et code de modèle uniques **par tenant** (migration V5) — la contrainte globale de V1 faisait échouer le deuxième tenant à sa première soumission ; décisions APPROVED/REJECTED/WITHDRAWN et réunions COMPLETED/CANCELLED définitives (409) ; rapport annuel : réception seulement depuis PENDING/OVERDUE, nouveau `PATCH /annual-reports/{id}/status` (REVIEWED, WAIVED) ; le délai moyen de traitement du tableau de bord vaut 0.0 sans données (plus de 38.0 inventé)
- feat(ethics): experts du comité (membres, affectation à un avis avec rapporteur unique), documents d'avis (références document-service), convocation et présences, point d'ordre du jour lié à un avis (n° CE) avec décision en séance, dossier de séance `GET /meetings/{id}/dossier` (migration V6) ; doc `docs/architecture/ethics-comite-reunions.md` (choix à valider, reste à construire)
- fix(pharmacy): dispensation refusée (409) si le stock non périmé est insuffisant, consommation FEFO sur plusieurs lots ; réception/import limités aux médicaments du tenant courant (fuite inter-tenant) ; statuts de lot finaux ; levée d'insu : approbateur = utilisateur authentifié, approbation non rejouable ; tableau de bord des péremptions corrigé
- feat(pharmacy): catalogue de médicaments (NaCl, etc.) géré par la pharmacie avec import CSV/XLSX, création d'un médicament depuis le catalogue (`catalogId`), composition des préparations (migration V4) ; structure de provenance (`source`, `source_id`) prête pour une source officielle, non branchée
- feat(pharmacy): moteur de synchronisation du catalogue avec une source officielle (`CatalogSourceConnector`, `POST /catalog/sync`, garde-fous contre un instantané vide ou tronqué) ; source retenue : SAM v2 (eHealth), connecteur non écrit — licence de réutilisation et spécification d'export à valider
- fix(exchange): transitions de statut contrôlées (409), lien d'étude seulement après acceptation, messagerie limitée au propriétaire (faille : lecture/écriture inter-utilisateurs), fermée hors demandes soumises en cours, réponses internes ajoutées, connexion sans fuite d'existence de compte, jeton de vérification retiré des journaux ; 5 tests
- fix(batch,ethics): rappels de rapports annuels réels par tenant (ethics calcule J-60/J-30/J-0 et reçoit l'accusé d'envoi, batch envoie aux secrétaires du comité) au lieu d'un faux envoi à une adresse codée en dur ; passage en OVERDUE corrigé (n'avait lieu que si le rappel J-60 n'était pas marqué) ; les jobs échouent visiblement si auth-service est indisponible ou un tenant en erreur ; facturation mensuelle échoue explicitement (non implémentée) ; `ETHICS_SERVICE_URL` ajouté ; 9 tests. Voir `docs/api/batch-service.md`
- fix(document): isolation par tenant (tout utilisateur authentifié pouvait lire, télécharger et supprimer les documents de tous les établissements) — migration `V2__tenant_isolation.sql` (documents existants à rattacher à la main), chaînage des versions corrigé, suppression logique sans purge de l'objet, noms de fichier/extension/modèle PDF nettoyés, rôle insuffisant → 403 au lieu de 500 ; 7 tests. Voir `docs/api/document-service.md`
- fix(notification): identifiant utilisateur lu dans le claim `userId` (il était dérivé de l'e-mail : les notifications envoyées par batch/auth n'étaient jamais lisibles), flux SSE authentifié (il était public et pilotable par `?userId=`), tenant d'envoi limité à celui de l'appelant, `emailSent` fidèle au résultat réel, modèle d'e-mail validé, adresses retirées des journaux, 403 au lieu de 500 ; 4 tests. Frontend : SSE par `fetch` avec jeton. Voir `docs/api/notification-service.md`
- fix(admin): santé système réelle (les services valaient UP sans être appelés), statistiques sans chiffres inventés, export Excel du journal d'audit implémenté (documenté mais absent), configuration en mise à jour partielle et validée, `tenantId` renseigné dans le journal d'audit, pagination bornée ; 5 tests. Voir `docs/api/admin-service.md`
- fix(study): transitions de statut d'étude et de patient contrôlées (409), écritures réservées aux rôles CTC (étaient ouvertes à tout authentifié, externes compris), `PATCH /patients/{id}/status` ajouté, inclusion comptée sur les seuls patients inclus, unicité du numéro éthique à la modification, historique des statuts sans l'entité étude ; 4 tests. Voir `docs/api/study-service.md`
- fix(gateway): chemins ambigus refusés (contournement des sous-modules par `/ctc/./monitoring-visits`), en-têtes d'identité forgés retirés sur les chemins publics, limitation de débit sur l'auth des comptes externes, flux SSE non coupé à 30 s, actuator `metrics`/`gateway` non exposés par défaut ; 3 tests. Voir `docs/api/gateway.md`
- fix(auth): le verrouillage après 5 échecs ne se déclenchait jamais (compteur annulé avec l'exception de refus), réutilisation d'un refresh token révoqué = révocation de toutes les sessions, refresh refusé pour un compte désactivé ou supprimé ; 3 tests. Voir `docs/architecture/auth-flow.md`
- feat(billing): billing-service (8087) — factures par tenant (brouillon → émise → payée / annulée), numérotation continue `AAAA-NNNNN` à l'émission, montants et TVA recalculés côté serveur, isolation par tenant, rôles financiers ; route gateway, profil/bundle de déploiement `billing`, image CI ; 6 tests. Pas de génération depuis les contrats CTC, ni PDF/note de crédit (voir `docs/api/billing-service.md`)
- feat(billing): `POST /invoices/from-contract` — brouillon de la prochaine échéance d'un contrat CTC actif (montant = total HT ÷ N, dernier solde, plafond au total) ; ctc-service : `GET /financial-contracts/{id}` (rôles financiers) ; 2 tests
- chore(deploy): billing-service dans la production bare-metal — `fix-deploy.sh` (unité systemd `billing` sur 8087, `BILLING_SERVICE_HOST` du gateway, `CTC_SERVICE_URL`, build, démarrage, cible individuelle), base `clinitrak_billing` dans `setup-server.sh`, `check-health.sh` (billing + ports de production corrigés : study 8092, ethics 8093, ctc 8084, pharmacy 8085, exchange 8086). ; `deploy.sh` et les 12 unités `scripts/systemd/*` réalignés sur `fix-deploy.sh` (ports, variables `DB_*`/`*_DB_NAME`, URLs inter-services, mail/SMTP, `clinitrak-billing.service` ajoutée)
- feat(frontend): menu et routes selon les modules vendables du tenant — `activeModules`/`hasModule` (claim JWT `modules` décodée de l'access token, suit le refresh), `moduleGuard`, enum `ModuleCode`, filtre de la sidebar ; études/CTC → CTC, éthique, pharmacie, facturation, échanges, documents. Confort d'affichage : le gateway reste l'autorité
- feat(billing): notes de crédit — `doc_type`/`credited_invoice_id` (V2), série `NC-AAAA-NNNNN` distincte, crédit total ou partiel plafonné par la facture (HT et TTC), `POST/GET /invoices/{id}/credit-notes`, filtre `type` ; écran de détail (dialogue, liste des notes, lien vers la facture d'origine) ; 3 tests backend, 6 tests Angular. Règles à valider par la comptabilité
- feat(billing): PDF des factures et notes de crédit (Flying Saucer, données échappées) — `GET /invoices/{id}/pdf`, paramètres du vendeur `GET/PUT /api/v1/billing/settings` (V3, obligatoires pour imprimer), mention d'exonération, communication structurée belge optionnelle ; écran de paramètres et bouton PDF ; 6 tests backend, 5 tests Angular. Mentions légales à valider par la comptabilité
- feat(ctc,billing): échéancier réel — plan de facturation des contrats (client, TVA, échéances datées dont la somme égale le montant, `PUT /financial-contracts/{id}/billing-plan`, V3, modifiable en DRAFT seulement) et `POST /invoices/from-contract/{id}/due` qui crée les brouillons des échéances dues et non facturées (`contract_installment`, index unique V4) ; le découpage par nombre reste pour les contrats sans plan ; bouton « Échéances dues » dans la liste ; 4 tests ctc, 2 tests billing, 2 tests Angular. Saisie du plan dans le frontend CTC non faite
- feat(batch,ctc,billing): génération planifiée — `billingDueJob` (quotidien 04:00, `BATCH_JOB_BILLING_DUE`, remplace `monthlyBillingJob` jamais implémenté) crée les brouillons des échéances dues par tenant BILLING+CTC avec jeton de service ; `GET /financial-contracts/billable` ; `ROLE_SERVICE_BATCH` accepté sur la lecture d'un contrat et sur `from-contract/{id}/due` ; 4+1 tests, aucun e-mail de notification
- feat(billing): export comptable modulaire — SPI `InvoiceExporter` (un bean par format), formats `csv` (notes de crédit négatives, anti-injection de formules) et `json`, `GET /invoices/exports[/{format}]` par période ; dialogue d'export dans la liste ; 5 tests backend, 2 tests Angular. SAP (IDoc/FI) et UBL/Peppol non faits : formats cibles non spécifiés
- feat(billing,frontend): la pharmacie et le comité d'éthique créent des brouillons de facture — `origin` (MANUAL/CONTRACT/PHARMACY/ETHICS, V5), appelants restreints (`Caller`) limités à leurs propres brouillons (404 sinon), émission/paiement/annulation/crédit/PDF/export/paramètres réservés à la comptabilité (403) ; menu et écrans adaptés au rôle ; 4 tests backend, 2 tests Angular. Règles à valider par le métier
- feat(frontend): saisie du plan de facturation d'un contrat CTC (écran Contrats financiers) — client, TVA, échéances datées, contrôle de la somme = montant du contrat, lecture seule hors brouillon ; 5 tests Angular
- feat(frontend): bouton « Facturer » sur les tableaux de bord pharmacie et éthique (module BILLING + rôle autorisé, `canCreateInvoice`) ouvrant le formulaire de facture pré-rempli (`description`, `studyId` en paramètres d'URL) ; 4 tests Angular
- feat(ctc,billing,frontend): avenant au plan de facturation d'un contrat actif — `PUT /financial-contracts/{id}/billing-plan/amendment` (rangs conservés, échéances déjà facturées figées d'après billing-service `GET /invoices/contracts/{id}/installments`, nouveau montant et motif, 503 si billing injoignable ; `BILLING_SERVICE_URL` côté ctc, vide = billing non déployé) ; écran « Avenant » dans Contrats financiers ; 4 tests backend, 4 tests Angular
- feat(batch,billing,notification,frontend): e-mail « brouillons à relire » configurable par le métier — `draftNotificationRole` dans les paramètres de facturation (V6, défaut aucun e-mail), envoi par `billingDueJob` aux utilisateurs du rôle via notification-service (type `BILLING_DRAFTS_CREATED`, modèle `billing-drafts-created`), sélecteur dans l'écran Paramètres ; lien « Facturer » par ligne dans le stock pharmacie et la liste des avis CE (étude + libellé pré-remplis) ; 4 tests batch, 1 test Angular
- feat(billing,frontend): profils d'export comptable — le métier choisit et ordonne les colonnes (catalogue de 24), renomme les en-têtes, règle format csv/json, granularité ligne/document, séparateurs et signe des notes de crédit, sauvegarde le profil (V7) et le rejoue sur une période ; écran « Profils d'export » ; 8 tests backend, 7 tests Angular. Envoi du fichier non fait
- feat(billing,frontend): envoi des exports par webhook HTTPS — destinations (V8, jeton chiffré AES-256-GCM via `BILLING_SECRET_KEY`, garde SSRF, réservées aux administrateurs), envoi à la demande avec confirmation, historique des envois ; 11 tests backend, 3 tests Angular. Envoi planifié, nouvelle tentative et succès réel non faits/vérifiés
- feat(billing,batch,frontend): webhook d'export — signature HMAC-SHA256 optionnelle, 3 tentatives sur pannes passagères (`Idempotency-Key`), envois mensuels planifiés (V9, mois précédent, `exportScheduleJob` 04:30, `BATCH_JOB_EXPORT_SCHEDULE`), écran planification ; 8 tests billing, 2 batch, 3 Angular. Non vérifié : migration V9, succès réel contre un serveur HTTPS, alerte sur échec planifié non faite
- feat(batch,notification): alerte e-mail quand un envoi d'export planifié échoue (rôle comptable des paramètres de facturation, type `BILLING_EXPORT_FAILED`, gabarit `billing-export-failed`) ; 2 tests. Non vérifié : envoi réel du courriel
- feat(frontend): libellés de la facturation centralisés (`LabelService`, pipe `t`, dictionnaire `billing.*`, clés stables) — champs de la facture et statuts, point d'accroche de la v2 modulable ; 4 tests. Pas de personnalisation ni d'API (v2), autres écrans/modules non migrés ; voir `docs/FRONTEND-LABELS.md`
- feat(auth,frontend): libellés d'écran personnalisables par établissement — auth-service V7 `tenant_labels`, `GET/PUT /api/v1/tenants/me/labels` (remplacement complet, validation), chargement après connexion, écran Administration → Libellés ; CTC (contrats financiers) migré ; 5 tests auth, 5 Angular. Non vérifié : migration V7, appel réel via la passerelle ; PDF, e-mails et exports non concernés
- feat(frontend): libellés de la pharmacie (stock, dispensation, levée d'aveugle) et de l'éthique (avis, réunions, correspondance, rapports annuels) passés par le service central, proposés dans Administration → Libellés ; en-têtes de tableaux et champs de formulaires seulement (pas les titres, boutons ni options de listes)
- feat(frontend): libellés des études (formulaire, liste, fiche) et des documents passés par le service central (Administration → Libellés) ; en-têtes et champs seulement ; dans la fiche d'étude un même texte partage une même clé
- feat(frontend,gateway): champs configurables transposables (phase A) — registre `provideCustomObjectTypes`, composant `app-dynamic-fields` (saisie/lecture, validation miroir du serveur), administration Personnalisation → Champs (tous modules, option `CUSTOM_FIELDS`), branché sur étude (formulaire, fiche) et création d'avis CE ; règle gateway générique `/api/v1/*/field-definitions/**` ; plan global `docs/PLAN-CHAMPS-AJUSTABLES.md` ; 19 tests Angular, 1 gateway. Non vérifié : parcours réel navigateur + backend ; médicament et dossier CTC sans écran de saisie
- test(frontend): 33 tests Karma/Jasmine — `BillingService`, écrans liste/formulaire/détail de facturation, claim `modules` du store (premiers tests du frontend)
- fix(frontend): la locale `fr-BE` utilisée par les pipes `currency` des écrans de facturation n'était enregistrée nulle part (NG0701 à l'affichage d'un montant) — `registerAppLocales()` appelé dans `main.ts`
- feat(frontend): module Facturation — liste paginée avec filtre de statut et retards, formulaire de brouillon (lignes, aperçu des totaux), détail avec émission / paiement / annulation (motif) / suppression, génération d'une échéance depuis un contrat CTC ; accès ouvert aussi à CTC_PM. Non compilé ni testé (dépendances npm non installées)
- fix(auth): migration `V6__missing_business_roles.sql` — rôles CTC_MANAGER, CE_MEMBER, STUDY_COORDINATOR, QUALITY_MANAGER, BIOSTATISTICIAN utilisés par les `@PreAuthorize` mais jamais créés (impossibles à attribuer) ; permissions à définir
- feat(custom-fields): champs configurables par tenant et type d'objet (bibliothèque partagée `custom-fields`, définitions + valeurs JSONB, droits par champ, champs système), branchés sur les études (study-service V2), les revues éthiques (ethics V4), les médicaments (pharmacy V3) et les dossiers CTC (ctc V2, + `PUT /ctc/sponsor-studies/{id}`)
- feat(auth,gateway): module vendable `CUSTOM_FIELDS` (option payante pour modifier les définitions de champs), règles gateway `writeOnly`
- feat(auth): limitation de débit des endpoints sensibles (`/internal/**`, invitation, login/refresh)
- feat(deploy,gateway): mot de passe Redis (`REDIS_PASSWORD`, généré par `install.sh`, exigé par le compose)

### Fixed
- fix(auth,security): `POST /api/v1/auth/register` n'est plus public (n'importe qui pouvait créer un ROLE_SUPER_ADMIN) : réservé à SUPER_ADMIN/ADMIN_TENANT, scripts adaptés
- fix(auth): `application.yml` — la clé `spring.jackson.serialization.write-dates-as-timestamps` n'existe plus avec Jackson 3 et empêchait le démarrage d'auth-service (Spring Boot 4)

### Changed
- chore(backend): migration Spring Boot 3.5.16 → 4.2.1 (Spring Framework 7, Security 7, Jackson 3, Spring Batch 6.1), Spring Cloud 2026.0.1, springdoc 3.3.1
  - starters renommés : web→webmvc, aop→aspectj, liquibase-core→spring-boot-starter-liquibase, gateway→gateway-server-webflux ; starters de test webmvc/data-jpa/security
  - Jackson 3 (`tools.jackson`), `@MockBean`→`@MockitoBean`, packages de tests déplacés, `DaoAuthenticationProvider(userDetailsService)`, `Specification.unrestricted()` (and(null) interdit), Spring Batch 6 (JobExplorer→JobRepository, nouveaux packages), exclusions auto-config billing-service
- chore(backend): migration Java 21 → 25 (LTS) ; Spring Boot 3.3.4 → 3.5.16, Spring Cloud 2023.0.3 → 2025.0.1
- MapStruct 1.5.5 → 1.6.3, jjwt 0.12.5 → 0.12.7, springdoc 2.5.0 → 2.8.13, Testcontainers 1.20.1 → 1.21.3
- Dockerfiles (maven:3.9.11-eclipse-temurin-25 / eclipse-temurin:25-jre-alpine), CI setup-java 25
- Scripts de déploiement et unités systemd : JAVA_HOME=/home/claude-worker/tools/jdk-25 (le JDK 25 doit y être installé/lié sur le serveur)
- test(backend): les tests @WebMvcTest démarrent à nouveau (MockBean TenantResolver, JpaMetamodelMappingContext, auditorProvider) ; stubs Mockito inutiles passés en lenient. filtres JWT mockés laissés passants ; DispensationServiceTest corrigé. Restent seuls en échec les tests Testcontainers (Docker requis)
- Spring Boot 4 non traité (migration majeure à planifier séparément)

---

## [0.10.0] — 2026-05-17

### Session 11 — Refonte complète du tableau de bord Angular + endpoints dashboard backend

**Agents impliqués** : frontend, backend

#### Ajouté — Dashboard Angular (`clinitrak-frontend/src/app/features/dashboard/`)

- `dashboard.models.ts` : interfaces TypeScript dédiées au dashboard
  - `DashboardCard` : configuration des cartes de module (route, icon, color, roles requis)
  - `UrgentTask` : tâche urgente avec moduleRoute pour le filtrage RBAC
  - `TimelineItem` : événement timeline avec moduleRoute pour le filtrage RBAC
  - `DashboardStats` et sous-types par module (StudyStats, EthicsStats, CtcStats, PharmacyStats, ExchangeStats, AdminStats)

- `dashboard.service.ts` : service Angular chargement parallèle des données réelles
  - `forkJoin` sur tous les modules pour un seul rendu cohérent
  - Appels HTTP vers les vrais endpoints backend : study, ethics, ctc, pharmacy, exchange, admin
  - Gestion d'erreur par module (un service DOWN ne bloque pas les autres)

- `dashboard.component.ts` : composant standalone Angular 20 avec signals
  - `visibleCards` : computed RBAC — filtre les cartes selon les rôles du user connecté
  - `allowedRoutes` : computed dérivé de `visibleCards` pour filtrer tâches et timeline
  - `filteredUrgentTasks` : computed — masque les tâches des modules inaccessibles
  - `filteredTimeline` : computed — masque les événements timeline des modules inaccessibles
  - Animation count-up au chargement des KPIs
  - Raccourci clavier Ctrl+K (recherche globale, préparation future)

- `dashboard.component.html` : template complet
  - Header avec salutation personnalisée (nom du user via signal)
  - Bandeau alertes urgentes (stock critique, délais CE, etc.)
  - Grille KPI adaptative selon les droits RBAC
  - Module-cards avec stats secondaires et liens directs
  - Widget tâches urgentes avec badges de priorité
  - Widget timeline des derniers événements

- `dashboard.component.scss` : design system cohérent avec la page login
  - Glassmorphism (backdrop-filter blur, transparence)
  - Tokens couleurs par module (étude, ethics, ctc, pharmacy, exchange, admin)
  - Transitions et hover sur les cards
  - Responsive grid (1 col mobile, 2 col tablette, 3-4 col desktop)

#### Ajouté — Endpoints dashboard backend (3 services)

- **ethics-service** — `GET /api/v1/ethics/dashboard` : 3 champs supplémentaires
  - `pendingSubmissions` : nb de soumissions en attente de décision CE
  - `urgentDeadlines` : nb de rapports annuels dont l'échéance est dans les 30 jours
  - `averageProcessingDays` : durée moyenne de traitement des avis (JPQL native)
  - Fichiers modifiés : `EthicsDashboardResponse` (record étendu), `EthicsDashboardService`, `EthicsReviewRepository`

- **ctc-service** — `GET /api/v1/ctc/dashboard` : 2 champs supplémentaires
  - `activeDossiers` : nb de dossiers CTC actifs (statut non terminal)
  - `pendingManufacturing` : nb de demandes en attente de fabrication cellulaire
  - Fichiers modifiés : `CtcDashboardResponse` (record étendu), `CTCDashboardService`, `TrialDeskRequestRepository`

- **pharmacy-service** — `GET /api/v1/pharmacy/dashboard` : 2 champs supplémentaires
  - `dispensationsToday` : nb de dispensations effectuées aujourd'hui
  - `criticalStock` : nb de médicaments en rupture ou stock critique (< seuil)
  - Fichiers modifiés : `PharmacyDashboardResponse` (record étendu), `PharmacyDashboardService`, `DrugStockRepository`

#### Modifié

- `dashboard.component.ts` : remplacement du skeleton statique (session 2) par le composant complet avec vraies données

---

## [0.9.1] — 2026-05-12

### Session 10 — Déploiement production effectif + corrections

**Agents impliqués** : backend, devops

#### Corrigé — Conflits de ports

- study-service : port 8082 → **8092** (8082 occupé par arsbotanica sur vmi2936009)
- ethics-service : port 8083 → **8093** (8083 occupé par CareTrack sur vmi2936009)
- `gateway/src/main/resources/application.yml` : routes study et ethics mises à jour
- `ethics-service/src/main/resources/application.yml` : `SERVER_PORT` et `STUDY_SERVICE_URL` mis à jour
- `ctc-service/src/main/resources/application.yml` : `STUDY_SERVICE_URL` mis à jour (8082 → 8092)
- `pharmacy-service/src/main/resources/application.yml` : `STUDY_SERVICE_URL` mis à jour

#### Corrigé — Mail health indicator (HTTP 503 en production)

- `ethics-service/src/main/resources/application.yml` : `management.health.mail.enabled: false`
- `notification-service/src/main/resources/application.yml` : `management.health.mail.enabled: false`
- Sans SMTP disponible en prod, Spring Boot signalait le service DOWN — corrigé

#### Corrigé — Spring Batch 5.x `@Configuration` obligatoire

- `batch-service/.../WeeklyReportJob.java` : `@Component` → `@Configuration("weeklyReportJobConfiguration")`
- `batch-service/.../MonthlyBillingJob.java` : `@Component` → `@Configuration("monthlyBillingJobConfiguration")`
- `@Component` + `@Bean(name=...)` = bean dupliqué → `BeanDefinitionOverrideException`

#### Ajouté — `fix-deploy.sh` (remplace `deploy.sh` pour le bare-metal)

- Variable `COMMON_DB` centralisée : passe `-DDB_HOST -DDB_PORT=5433 -DDB_USER -DDB_USERNAME -DDB_PASSWORD` à chaque service
- Support `TARGET=<service>` pour déploiement individuel
- Support `SKIP_FRONTEND=1` / `SKIP_BACKEND=1`
- Utilise `pg_isready -h localhost -p 5433` pour vérifier PostgreSQL (robuste en contexte sudo)
- Notification service : variable SMTP (`-DSMTP_HOST`) distincte de `MAIL_HOST`

#### Corrigé — Frontend Angular 20

- `clinitrak-frontend/angular.json` : créé (absent du repo), workspace Angular 20 standard
- `clinitrak-frontend/package.json` : TypeScript `~5.5.0` → `~5.8.0` (requis par Angular 20)
- `clinitrak-frontend/package.json` : ajout `@angular/cdk` et `chart.js` (peer deps PrimeNG 17)
- `clinitrak-frontend/src/styles.css` : déplacement des `@import` avant `@tailwind` (spec CSS)
- Corrections PrimeNG 17 API dans 12+ composants :
  - `primeng/textarea` → `primeng/inputtextarea`
  - `primeng/datepicker` → `primeng/calendar`
  - `severity="warn"` → `severity="warning"`
  - Types `severity` : `string` → union type PrimeNG 17

#### Ajouté — Documentation

- `docs/DEPLOYMENT.md` : réécriture complète avec vrais ports, commandes exactes, pièges connus, procédure accès utilisateurs
- `CLAUDE.md` : correction des ports production (8092/8093)

#### Production — Statut au 2026-05-12

Tous les services déployés et opérationnels sur `clinitrak.gilmotech.be` :

| Service | Port | Statut |
|---------|------|--------|
| gateway | 8080 | ✅ UP |
| auth | 8081 | ✅ UP |
| study | 8092 | ✅ UP |
| ethics | 8093 | ✅ UP |
| ctc | 8084 | ✅ UP |
| pharmacy | 8085 | ✅ UP |
| exchange | 8086 | ✅ UP |
| document | 8088 | ✅ UP |
| batch | 8089 | ✅ UP |
| notification | 8090 | ✅ UP |
| admin | 8091 | ✅ UP |

---

## [0.9.0] — 2026-05-12

### Session 9 — Infrastructure de déploiement bare-metal (production)

**Agents impliqués** : devops

#### Ajouté — Scripts de déploiement

- `scripts/setup-server.sh` : initialisation serveur une seule fois (sudo requis)
  - Installation Redis 7 via apt + activation systemd
  - Téléchargement et installation du binaire MinIO + service systemd
  - Création des 10 bases PostgreSQL (port 5433) avec user `clinitrak`
  - Création des répertoires `/home/claude-worker/clinitrak/jars/` et `/var/log/clinitrak/`
  - Enregistrement des services systemd CliniTrak

- `scripts/deploy.sh` : déploiement principal (source .env.prod && sudo -E)
  - Validation des 6 secrets obligatoires avec longueur minimale
  - Correction des permissions (chown claude-worker) avant chaque build
  - Build Maven par service (`-pl <module> -am -DskipTests`) + copie JAR vers `jars/`
  - Installation des fichiers systemd avec substitution des `PLACEHOLDER_*` via `sed`
  - Redémarrage ordonné des 11 services avec health check 45s
  - Build Angular avec `--legacy-peer-deps` obligatoire
  - Synchronisation automatique de la config Nginx
  - Cibles : `all`, `backend`, `frontend`, ou tout service individuel (`auth`, `gateway`, etc.)

- `scripts/check-health.sh` : monitoring rapide
  - Actuator `/health` pour les 11 services (ports 8080-8091)
  - Statut systemd des 11 services
  - Vérification Redis (`redis-cli ping`), PostgreSQL (`pg_isready -p 5433`), MinIO

#### Ajouté — Fichiers systemd (11 services)

- `scripts/systemd/clinitrak-gateway.service` (port 8080)
- `scripts/systemd/clinitrak-auth.service` (port 8081)
- `scripts/systemd/clinitrak-study.service` (port 8082)
- `scripts/systemd/clinitrak-ethics.service` (port 8084)
- `scripts/systemd/clinitrak-ctc.service` (port 8085)
- `scripts/systemd/clinitrak-pharmacy.service` (port 8086)
- `scripts/systemd/clinitrak-exchange.service` (port 8087)
- `scripts/systemd/clinitrak-document.service` (port 8088)
- `scripts/systemd/clinitrak-batch.service` (port 8089)
- `scripts/systemd/clinitrak-notification.service` (port 8090)
- `scripts/systemd/clinitrak-admin.service` (port 8091)

  Tous : `User=claude-worker`, `MaxRAMPercentage=20.0`, `Restart=always`, `RestartSec=15`,
  logs vers `/var/log/clinitrak/<service>.log`, valeurs sensibles en `PLACEHOLDER_*`.

#### Ajouté — Config Nginx

- `scripts/nginx/clinitrak.gilmotech.be` : vhost complet
  - Redirect HTTP → HTTPS
  - SSL TLS 1.2/1.3 (Let's Encrypt)
  - Proxy `/api/` → gateway port 8080 avec support SSE (buffering off)
  - Proxy `/swagger-ui/` et `/v3/api-docs`
  - Proxy `/minio/` → console MinIO port 9001
  - SPA fallback `try_files $uri $uri/ /index.html`
  - Headers de sécurité (X-Frame-Options, X-Content-Type-Options, etc.)
  - Gzip

#### Ajouté — Template secrets

- `.env.prod` : template de production (hors git — ajouté au `.gitignore`)

#### Modifié

- `.gitignore` : ajout de `.env.prod` et `*.env.prod.local`
- `docs/DEPLOYMENT.md` : réécriture complète en mode bare-metal
  - Tableau de mapping services/ports/bases/fichiers systemd
  - Procédure en 4 étapes (setup, nginx+ssl, premier déploiement, déploiements partiels)
  - Variables obligatoires avec commandes de génération
  - Gestion systemd, ordre de démarrage des dépendances
  - Pièges spécifiques bare-metal (placeholder Spring, permissions root, npm legacy-peer-deps)
  - Section troubleshooting complète

---

## [0.8.1] — 2026-05-12

### Session 7 (suite) — Corrections d'intégration frontend/backend

**Agents impliqués** : orchestrateur (corrections directes)

#### Corrigé — notification-service

- `NotificationController` : ajout endpoints manquants `GET /unread-count` et `PATCH /read-all`
- `NotificationService` : ajout méthodes `countUnread(UUID)` et `markAllAsRead(UUID)`

#### Corrigé — document-service

- `DocumentController` : ajout de l'alias `/api/v1/documents/{id}/download-url` (en plus de `/download`) pour aligner avec le service Angular

#### Corrigé — Frontend Angular

- `notification.service.ts` : connexion SSE via `?userId=UUID` (au lieu de `?token=JWT`) — alignement avec le backend ; import `currentUser` depuis auth.store
- `tenant.interceptor.ts` : priorité 1 sur `localStorage[ct_tenant_override]` pour le TenantSwitcher SUPER_ADMIN du topbar

#### Documentation

- `docs/DEPLOYMENT.md` : section "Serveur cible" ajoutée (vmi2936009, IP, DNS, nginx config, build frontend, pièges CareTrack)

---

## [0.8.0] — 2026-05-11

### Session 8 — document-service, notification-service, batch-service, gateway complets

**Agents impliqués** : backend

#### Ajouté — document-service (port 8088)

- `DocumentServiceApplication.java` : point d'entrée
- `domain/entity/Document.java` : entité JPA avec versioning (parentDocumentId, version counter)
- `domain/enums/DocumentType.java` : PDF, XLSX, DOCX, RTF, IMAGE
- `domain/enums/ModuleSource.java` : STUDY, ETHICS, CTC, PHARMACY, EXCHANGE
- `domain/repository/DocumentRepository.java` : requêtes JPQL multi-critères et historique de versions
- `dto/DocumentUploadRequest.java`, `DocumentResponse.java`, `PdfGenerationRequest.java` : records Java
- `service/DocumentStorageService.java` : upload/download/delete MinIO avec URLs présignées 15min
- `service/DocumentService.java` : upload avec versioning automatique, soft-delete, génération PDF via Thymeleaf + Flying Saucer
- `mapper/DocumentMapper.java` : MapStruct Document → DocumentResponse
- `controller/DocumentController.java` : 6 endpoints (upload multipart, download, list, delete, generate-pdf, versions)
- `config/MinioConfig.java` : initialisation bucket automatique au démarrage
- `config/SecurityConfig.java`, `JpaConfig.java`, `OpenApiConfig.java`
- `exception/GlobalExceptionHandler.java`, `DocumentNotFoundException.java`, `StorageException.java`
- `resources/application.yml` : port 8088, multipart 50MB, MinIO, Thymeleaf
- `resources/db/changelog/V1__init_document.sql` : table documents + 5 index
- `resources/templates/pdf/default.html` : template PDF de base
- `pom.xml` mis à jour : MinIO 8.5.11, Flying Saucer, Thymeleaf, JWT
- Test d'intégration TestContainers : persistance, soft-delete, recherche multi-critères

#### Ajouté — notification-service (port 8090)

- `NotificationServiceApplication.java` : point d'entrée
- `domain/entity/Notification.java` : entité JPA avec read/emailSent tracking
- `domain/enums/NotificationType.java` : 8 types de notifications
- `domain/repository/NotificationRepository.java` : recherche par userId, comptage non-lus
- `dto/SendNotificationRequest.java`, `NotificationResponse.java`, `SseEvent.java` : records Java
- `service/EmailService.java` : Spring Mail + Thymeleaf, `@Retryable` 3 tentatives (2s backoff), `@Recover` fallback
- `service/NotificationService.java` : envoi email async, persistance, push SSE
- `sse/SseEmitterRegistry.java` : registre ConcurrentHashMap par userId, cleanup @Scheduled 5min, heartbeat à la connexion
- `controller/NotificationController.java` : 4 endpoints (send, my, read, stream SSE)
- `config/RetryConfig.java` : `@EnableRetry`, `@EnableAsync`, `@EnableScheduling`
- `resources/application.yml` : port 8090, SMTP MailHog dev
- `resources/db/changelog/V1__init_notification.sql` : table notifications + 5 index
- Templates email Thymeleaf : email-base.html, study-status-change.html, submission-received.html, stock-alert.html, annual-report-due.html
- `pom.xml` mis à jour : Spring Mail, Spring Retry, spring-aspects
- Test d'intégration TestContainers : persistance, recherche par userId, comptage non-lus

#### Ajouté — batch-service (port 8089)

- `BatchServiceApplication.java` : point d'entrée
- `job/NightlyReminderJob.java` : job rappels nocturnes (2h00) via NotificationClient
- `job/WeeklyReportJob.java` : job rapport hebdomadaire (lundi 6h00) via PharmacyClient + NotificationClient
- `job/MonthlyBillingJob.java` : job facturation mensuelle (1er du mois 3h00)
- `scheduler/BatchScheduler.java` : `@Scheduled` pour les 3 jobs, `launchJob()` réutilisable
- `feign/NotificationClient.java` : POST `/api/v1/notifications/send`
- `feign/PharmacyClient.java` : GET `/api/v1/pharmacy/medications/alerts`
- `controller/BatchController.java` : trigger manuel, historique JobExplorer, statut par job
- `config/BatchConfig.java` : `@EnableBatchProcessing`, `@EnableScheduling`
- `config/FeignConfig.java` : `@EnableFeignClients`, logger BASIC, ErrorDecoder
- `resources/application.yml` : port 8089, `spring.batch.jdbc.initialize-schema: always`, job auto-démarrage désactivé
- `pom.xml` mis à jour : Spring Batch, spring-batch-test, OpenFeign
- Test d'intégration TestContainers : vérification configuration des 3 jobs

#### Ajouté — gateway (port 8080)

- `GatewayApplication.java` : point d'entrée
- `filter/GlobalJwtFilter.java` : GlobalFilter ordre -100, paths publics allowlist, validation JWT jjwt 0.12.x, propagation claims (X-User-Email, X-User-Id, X-User-Roles, X-Tenant-ID), 401 RFC 7807
- `filter/GatewayLoggingFilter.java` : GlobalFilter ordre -99, log méthode + path + tenant + user + durée ms
- `config/RateLimiterConfig.java` : KeyResolver par userId (authentifié) ou IP (anonyme)
- `resources/application.yml` : 10 routes complètes, CORS global, Redis rate limiter, httpclient timeouts
- `pom.xml` mis à jour : JWT jjwt 0.12.x
- `Dockerfile` : multi-stage Maven + JRE Alpine
- `docker-compose.yml` : gateway enrichi avec JWT_SECRET + 10 variables *_SERVICE_HOST

---

## [0.7.0] — 2026-05-11

### Session 7 — Infrastructure complète + CI/CD + documentation

**Agents impliqués** : devops

#### Ajouté — Dockerfiles (3 nouveaux services)

- `document-service/Dockerfile` : multi-stage Maven + JRE Alpine (port 8088)
- `notification-service/Dockerfile` : multi-stage Maven + JRE Alpine (port 8090)
- `batch-service/Dockerfile` : multi-stage Maven + JRE Alpine (port 8089)

#### Ajouté — docker-compose.yml (3 nouveaux services)

- `clinitrak-document` (port 8088) : variables MINIO_ENDPOINT, MINIO_ACCESS_KEY/SECRET_KEY, depends_on postgres + minio
- `clinitrak-notification` (port 8090) : variables MAIL_HOST/PORT, depends_on postgres + mailhog
- `clinitrak-batch` (port 8089) : variables NOTIFICATION_SERVICE_URL, PHARMACY_SERVICE_URL, depends_on postgres + clinitrak-notification

#### Vérifié (aucune modification requise)

- `scripts/init-db.sql` : bases `clinitrak_document`, `clinitrak_notification`, `clinitrak_batch` déjà créées avec GRANT depuis session 2

#### Ajouté — CI/CD GitHub Actions

- `.github/workflows/build-and-test.yml` : build Maven + tests JUnit (ubuntu-latest, Java 21 Temurin) + build Angular prod + tests ChromeHeadless
- `.github/workflows/docker-build.yml` : build et push GHCR pour 11 services (strategy matrix), déclenché sur push main et tags v*
- `.github/workflows/deploy-staging.yml` : pipeline de déploiement staging (commenté, prêt à connecter à l'infrastructure réelle), déclenché sur push develop

#### Ajouté — Documentation

- `docs/DEPLOYMENT.md` : guide production complet (prérequis, variables obligatoires, ordre de démarrage, health checks, migrations Liquibase, troubleshooting)
- `docs/TENANT-SETUP.md` : guide onboarding hôpital (création tenant, modules, invitation admin, SMTP, checklist, résolution problèmes)
- `docs/ADR/ADR-001-multi-tenant.md` : décision RLS applicatif vs schémas séparés vs bases séparées
- `docs/ADR/ADR-002-jwt-exchange.md` : décision JWT distinct pour utilisateurs externes (isolation sécurité)
- `docs/ADR/ADR-003-minio-storage.md` : décision MinIO vs filesystem local vs PostgreSQL bytea

#### Modifié

- `.env.example` : ajout variables DOCUMENT_DB_NAME, NOTIFICATION_DB_NAME, BATCH_DB_NAME, NOTIFICATION_SERVICE_URL, PHARMACY_SERVICE_URL (MINIO_ACCESS/SECRET_KEY déjà présentes)

---

## [0.6.1] — 2026-05-11

### Session 6b — Consolidation DevOps + documentation API complète

**Agents impliqués** : devops

#### Vérifié (aucune modification requise)

- `exchange-service/Dockerfile` : conforme au standard (port 8086, multi-stage, user non-root)
- `admin-service/Dockerfile` : conforme au standard (port 8091, multi-stage, user non-root)
- `docker-compose.yml` : services `clinitrak-exchange` et `clinitrak-admin` déjà présents et corrects
- `scripts/init-db.sql` : bases `clinitrak_exchange` et `clinitrak_admin` déjà créées avec GRANT
- `.env.example` : variables `EXCHANGE_JWT_SECRET` et `ADMIN_DB_NAME` déjà présentes

#### Mis à jour

- `docs/api/exchange-service.md` : réécriture complète au format standard (endpoints détaillés,
  request/response JSON, codes d'erreur, architecture double-JWT, tableau des variables d'env)
- `docs/api/admin-service.md` : réécriture complète au format standard (endpoints détaillés,
  tableau query params audit-logs, export Excel, health check, notes d'architecture)

---

## [0.6.0] — 2026-05-11

### Session 6 — exchange-service + admin-service complets

**Agents impliqués** : backend, frontend, devops (parallèle)

#### Ajouté — exchange-service (backend, port 8086)

- `exchange-service/pom.xml` : Spring Mail, jjwt, MapStruct
- **Enums** (5) : ExternalUserRole, TargetModule, ExchangeRequestType, ExchangeStatus, SenderType
- **Entités JPA** (4) : ExternalUser (BCrypt + email verification), ExchangeRequest, ExchangeDocument, ExchangeMessage
- **Services** (3) : ExternalUserService (register+login+verify), ExchangeRequestService (CRUD+submit+link), ExchangeMessageService
- **JWT externe** : ExchangeJwtService avec clé EXCHANGE_JWT_SECRET distincte + ExchangeJwtFilter
- **Controllers** (2) : ExchangeAuthController (public), ExchangeRequestController (externe+interne)
- **Liquibase** : V1__init_exchange.sql (4 tables, 4 index, 4 triggers)

#### Ajouté — admin-service (backend, port 8091)

- `admin-service/pom.xml` : Apache POI 5.2.5, jjwt, MapStruct
- **Enums** (3) : TenantStatus, SubscriptionType, ModuleType
- **Entités JPA** (2) : AdminTenant (JSONB config, Set<ModuleType>), SystemAuditLog (insert-only)
- **Services** (4) : TenantService, UserInviteService, AuditLogService (export Excel POI), SystemHealthService
- **Controllers** (4) : TenantController, UserAdminController, AuditLogController (export xlsx), SystemController
- **Liquibase** : V1__init_admin.sql (3 tables, 5 index)

#### Ajouté — clinitrak-frontend (Angular)

- `core/models/exchange.model.ts` + `core/models/admin.model.ts`
- `core/services/exchange.service.ts` + `core/services/admin.service.ts`
- Module exchange (6 composants) : LandingPage (layout public), ExternalRegistration, ExchangeLogin, RequestWizard (p-steps 6 étapes), RequestTracking (p-timeline), Messaging
- Module admin (5 composants) : SystemDashboard (p-knob, p-progressBar), TenantList, TenantConfig, UserManagement (p-pickList), AuditLogViewer (export Excel)

#### Ajouté — DevOps

- `exchange-service/Dockerfile` (port 8086), `admin-service/Dockerfile` (port 8091)
- `docker-compose.yml` : services `clinitrak-exchange` et `clinitrak-admin`
- `docs/api/exchange-service.md`, `docs/api/admin-service.md`
- `docs/database/schema.md` : tables exchange + admin
- `.env.example` : EXCHANGE_DB_NAME, EXCHANGE_JWT_SECRET, ADMIN_DB_NAME

---

## [0.5.0] — 2026-05-11

### Session 5 — pharmacy-service complet + module Angular Pharmacie

**Agents impliqués** : backend, frontend, devops (parallèle)

#### Ajouté — pharmacy-service (backend)

- `pharmacy-service/pom.xml` : Apache POI 5.2.5, Flying Saucer 9.4.0, Spring Mail
- **Enums** (6) : DrugCategory, DrugRegulatoryStatus, StockStatus, DrugForm, BillingStatus, AlertType
- **Entités JPA** (5) : InvestigationalDrug (randomizationCode AES-256), DrugStock, Dispensation, PharmacyBilling, EmergencyUnblinding
- **Repositories** (5) : findLowStock @Query, requêtes expiry date
- **Services** (7) : EncryptionService (AES), DrugService, DrugStockService (import CSV/XLSX Apache POI), DispensationService (décrémente stock), EmergencyUnblindingService (double validation + déchiffrement), PharmacyAlertService (@Scheduled J-7/J-30/stock), PdfReportService (Flying Saucer), PharmacyDashboardService
- **Controllers** (4) : DrugController, StockController (+ import multipart), DispensationController, DashboardController (dashboard + alerts + PDF + unblinding)
- **Liquibase** : V1__init_pharmacy.sql (5 tables, 8 index, 5 triggers)
- **Tests** : DrugServiceTest, DispensationServiceTest, PharmacyDrugControllerTest

#### Ajouté — clinitrak-frontend (Angular)

- `core/models/pharmacy.model.ts` : 6 enums + 7 interfaces + severity maps + options dropdown
- `core/services/pharmacy.service.ts` : 11 méthodes HTTP
- `features/pharmacy/pharmacy.routes.ts` : 7 routes lazy-loaded
- `pharmacy-dashboard/` : 6 KPIs + alertes urgentes
- `drug-stock/` : p-table + coloration péremption CSS + dialog statut
- `dispensation-form/` : ReactiveForm + historique patient
- `stock-receipt/` : saisie manuelle + import fichier natif HTML5
- `expiry-alert/` : alertes groupées p-message + p-badge par type
- `emergency-unblinding/` : dialog 2 étapes + confirmation sécurisée + révélation traitement
- `pharmacy-report/` : téléchargement PDF blob

#### Ajouté — DevOps

- `pharmacy-service/Dockerfile` : multi-stage Maven + JRE Alpine (port 8085)
- `docker-compose.yml` : service `clinitrak-pharmacy` avec PHARMACY_ENCRYPTION_KEY
- `docs/api/pharmacy-service.md` : 12 endpoints + enums + fonctionnalités spéciales
- `docs/database/schema.md` : 5 tables pharmacy-service
- `.env.example` : PHARMACY_DB_NAME, PHARMACY_ENCRYPTION_KEY, LOW_STOCK_THRESHOLD

---

## [0.4.0] — 2026-05-10

### Session 4 — ctc-service complet + module Angular CTC

**Agents impliqués** : backend, frontend, devops (parallèle)

#### Ajouté — ctc-service (backend)

- `ctc-service/pom.xml` : dépendances complètes (jjwt, MapStruct, Feign, TestContainers)
- **Enums** (17) : DeskType, RequestType, RequestStatus, Priority, VisitType, VisitStatus, ContractType, ContractStatus, Currency, BillingSchedule, AnalysisType, DataFormat, StatisticsStatus, EventType, Severity, EventStatus, RegulatoryStatus
- **Entités JPA** (6) : TrialDeskRequest, MonitoringVisit, FinancialContract, StatisticsRequest, SponsorCUSLStudy (budgets + milestones JSONB), QualityEvent
- **Repositories** (6) : avec requêtes JPQL filtrées par tenantId et deleted=false
- **DTOs records** (14) : create/response/assign/statusUpdate par entité
- **CtcMapper** (MapStruct) : mapping entités ↔ DTOs avec labels enum
- **Services** (8) : TrialDeskRequestService, MonitoringVisitService, FinancialContractService, StatisticsRequestService, SponsorStudyService, QualityEventService, CTCDashboardService, StudyTimelineService
- **Controllers** (5) : TrialDeskRequestController, MonitoringVisitController, FinancialContractController, StatisticsRequestController, CTCDashboardController (dashboard + sponsor + quality + timeline)
- **Feign Client** : StudyServiceClient vers study-service (JWT + X-Tenant-ID)
- **Liquibase** : V1__init_ctc.sql (6 tables + 1 table de jointure, index, triggers)
- **Tests** : TrialDeskRequestServiceTest (Mockito), QualityEventRepositoryTest (TestContainers), TrialDeskRequestControllerTest (MockMvc)

#### Ajouté — clinitrak-frontend (Angular)

- `core/models/ctc.model.ts` : 16 enums + 8 interfaces + severity maps + dropdown options
- `core/services/ctc.service.ts` : 16 méthodes HTTP
- `features/ctc/ctc.routes.ts` : 9 routes lazy-loaded
- `features/ctc/ctc-dashboard/` : KPIs + demandes récentes
- `features/ctc/desk-request-list/` : vue kanban par statut + dialogs création/assignation
- `features/ctc/study-timeline/` : PrimeNG p-timeline avec icônes et couleurs par sévérité
- `features/ctc/monitoring-plan/` : p-table + filtres signaux computed
- `features/ctc/financial-dashboard/` : p-chart doughnut + bar + tableau contrats
- `features/ctc/quality-tracker/` : KPIs alertes + table + bannière critique
- `features/ctc/sponsor-study-dashboard/` : barre progression budget + statut réglementaire
- `features/ctc/statistics-request-form/` : tableau + dialog formulaire
- `features/ctc/ctc-study-detail/` : p-tabView 5 onglets CTC par étude

#### Ajouté — DevOps

- `ctc-service/Dockerfile` : multi-stage Maven + JRE Alpine (port 8084)
- `docker-compose.yml` : service `clinitrak-ctc` avec healthcheck
- `docs/api/ctc-service.md` : documentation 15 endpoints
- `docs/database/schema.md` : 6 tables ctc-service documentées
- `.env.example` : variable CTC_DB_NAME ajoutée

---

## [0.3.0] — 2026-05-09

### Session 3 — ethics-service complet + module Angular CE

**Agents impliqués** : backend, frontend, devops (parallèle)

#### Ajouté — ethics-service (backend)

- `ethics-service/pom.xml` : + Feign Client, Thymeleaf, Flying Saucer PDF, Spring Mail
- **Enums** (6) : `ReviewType`, `ReviewDecision`, `MeetingType`, `MeetingStatus`, `AnnualReportStatus`, `TemplateType`
- **Entités JPA** (7) : `EthicsReview`, `Meeting`, `MeetingAgendaItem`, `AnnualReport`, `CorrespondenceTemplate`, `Correspondence`, `EthicsSequence`
  - `EthicsSequence` : table dédiée avec verrou pessimiste (PESSIMISTIC_WRITE) pour numérotation CE thread-safe
  - `EthicsReview` : numérotation auto format YYYY/NNNN (ex: 2026/0042)
- **Repositories** (7) avec méthodes dédiées pour reminders, verrou séquence
- **DTOs records** (11) : create/response pour reviews, meetings, agenda items, annual reports, templates, correspondence
- **Feign Client** : `StudyServiceClient` → GET /api/v1/studies/{id} + propagation JWT + X-Tenant-ID
- **`SequenceGeneratorService`** : isolation SERIALIZABLE + PESSIMISTIC_WRITE pour générer YYYY/NNNN sans collision
- **`TemplateEngineService`** : Thymeleaf StringTemplateResolver pour templates HTML stockés en base
- **`PdfGenerationService`** : Flying Saucer + OpenPDF (HTML → PDF)
- **`AnnualReportService`** : @Scheduled rappels automatiques J-60/J-30/J-0
- **Controllers** (5) : EthicsReview, Meeting, AnnualReport, Correspondence, Dashboard (16 endpoints)
- **Liquibase** : V1 (7 tables, triggers, index) + V2 (4 templates correspondance initiaux en FR)
- **Tests** : EthicsReviewServiceTest (Mockito), SequenceGeneratorServiceTest (TestContainers), EthicsReviewControllerTest (MockMvc)
- `ethics-service/Dockerfile` multi-stage

#### Ajouté — clinitrak-frontend (Angular)

- `core/models/ethics.model.ts` : 6 enums + 10 interfaces + severity mappings + options dropdowns
- `core/services/ethics.service.ts` : 16 méthodes Observable (toutes les API)
- `features/ethics/ethics.routes.ts` : 8 routes lazy-loaded
- `features/ethics/ethics-dashboard/` : KPIs + 5 derniers avis + prochaine réunion
- `features/ethics/ethics-study-list/` : p-table avis + dialog décision inline
- `features/ethics/ethics-review-form/` : p-stepper création/décision
- `features/ethics/meeting-calendar/` : FullCalendar (dayGrid + list + interaction)
- `features/ethics/meeting-detail/` : ordre du jour, présences, changement statut
- `features/ethics/correspondence-generator/` : sélection template + génération + téléchargement PDF
- `features/ethics/annual-report-tracker/` : p-table avec indicateurs visuels J-60/J-30/J-0

#### Ajouté — DevOps

- `ethics-service/Dockerfile` multi-stage (port 8083)
- `docker-compose.yml` : service `clinitrak-ethics` + `mailhog` (intercepteur email dev, UI port 8025)
- `.env.example` : variables ETHICS_DB_NAME, STUDY_SERVICE_URL, MAIL_*
- `docs/api/ethics-service.md` : documentation complète 16 endpoints + enums + PDF + Feign
- `docs/database/schema.md` : section ethics-service (7 tables)
- `docs/architecture/multi-tenant.md` : documentation stratégie multi-tenant
- `docs/architecture/auth-flow.md` : documentation flux JWT + propagation Feign

---

## [0.2.0] — 2026-05-09

### Session 2 — study-service complet + module Angular études

**Agents impliqués** : backend, frontend, devops (parallèle)

#### Ajouté — study-service (backend)

- `study-service/pom.xml` : dépendances complètes (jjwt, MapStruct, TestContainers, etc.)
- **Enums** (8) : `StudyType`, `SponsorType`, `StudyPhase`, `StudyStatus`, `ContactType`, `SubmissionType`, `SubmissionStatus`, `PatientStatus` — chacun avec label français
- **Entités JPA** (5) : `ClinicalStudy`, `StudyStatusHistory`, `StudyContact`, `Submission`, `Patient`
  - `ClinicalStudy` : numérotation auto ST-YYYY-NNNNN, 20+ champs, multi-tenant
  - `Patient` : pseudonymisé RGPD (patientCode uniquement, contrainte unique par étude)
- **Repositories** (5) : `ClinicalStudyRepository` (JpaSpecificationExecutor), + 4 autres
- **DTOs records** (14) : create/update/response/summary pour études, contacts, soumissions, patients
- **`ClinicalStudySpecification`** : 12 prédicats null-safe pour recherche multicritères
- **`StudyMapper`** (MapStruct) : avec méthodes default pour labels des enums
- **`StudyService`** : CRUD complet, génération studyNumber, statistiques, soft delete
- **`StudyController`** : 19 endpoints REST avec @PreAuthorize, @Valid, Swagger
- Sécurité : JWT validation locale (jjwt 0.12.x), TenantContext multi-tenant
- **Liquibase** : `V1__init_study.sql` (5 tables, triggers, index, séquence)
- **Tests** : `StudyServiceTest` (6 Mockito), `StudyRepositoryTest` (4 TestContainers), `StudyControllerTest` (5 MockMvc)

#### Ajouté — clinitrak-frontend (Angular)

- `core/models/study.model.ts` : tous les enums + interfaces + options dropdown
- `core/services/study.service.ts` : 15 méthodes HTTP
- `shared/components/study-status-badge/` : composant badge réutilisable (p-tag + severity mapping)
- `features/studies/studies.routes.ts` : 4 routes lazy-loaded
- `features/studies/study-list/` : recherche multicritères + p-table lazy + pagination
- `features/studies/study-detail/` : p-tabView 6 onglets (Général, Contacts, Soumissions, Patients, Historique, Documents)
- `features/studies/study-form/` : p-stepper 3 étapes (Identification → Détails → Confirmation)
- `dashboard.component.ts` : chargement des vraies statistiques depuis study-service

#### Ajouté — DevOps

- `study-service/Dockerfile` : multi-stage Maven + JRE Alpine (port 8082)
- `docker-compose.yml` : ajout service `clinitrak-study` avec healthcheck
- `scripts/init-db.sql` : création de toutes les bases de données (9 services)
- `docs/api/study-service.md` : documentation complète des 19 endpoints
- `docs/database/schema.md` : documentation des 5 tables study-service
- `.env.example` : variable STUDY_DB_NAME ajoutée

---

## [0.1.0] — 2026-05-09

### Session 1 — Initialisation complète du projet

**Agents impliqués** : backend, frontend, devops (session initiale unifiée)

#### Ajouté — Infrastructure Maven

- Structure Maven multi-modules : `clinitrak-parent` avec 12 modules enfants
  (`gateway`, `auth-service`, `study-service`, `ethics-service`, `ctc-service`,
  `pharmacy-service`, `exchange-service`, `billing-service`, `document-service`,
  `batch-service`, `notification-service`, `admin-service`)
- Parent POM avec Spring Boot 3.3.4 BOM, Java 21, gestion centralisée des versions :
  jjwt 0.12.5, MapStruct 1.5.5.Final, springdoc 2.5.0, testcontainers 1.20.1
- Profils Maven : `dev` (défaut), `staging`, `prod`
- Annotation processor Maven configuré (Lombok avant MapStruct — ordre critique)

#### Ajouté — auth-service (complet)

- `AuthServiceApplication.java` : point d'entrée avec `@EnableJpaAuditing`, `@EnableAsync`
- **Entités JPA** :
  - `BaseEntity` : UUID PK, timestamps Spring Data Auditing, soft-delete, version
  - `Tenant` : slug unique, domain, settings JSONB, contrainte de format slug
  - `User` : email unique par tenant, BCrypt, lockout (5 tentatives, 30min)
  - `Role` : 11 rôles système + rôles tenant-spécifiques possibles
  - `Permission` : format `RESOURCE:ACTION` (23 permissions initiales)
  - `RefreshToken` : rotation automatique, révocation, IP + UserAgent tracés
  - `AuditLog` : insert-only, persistance async via AOP
- **Repositories JPA** : 5 interfaces avec requêtes custom JPQL
- **DTOs immuables (records Java)** : `LoginRequest`, `LoginResponse`, `RegisterRequest`, `RefreshTokenRequest`
- **Sécurité** :
  - `JwtService` : génération + validation JWT (jjwt 0.12.x, HS256)
  - `JwtAuthenticationFilter` : `OncePerRequestFilter`, retry refresh sur 401
  - `UserDetailsServiceImpl` : username format `email:tenantId`
  - `SecurityConfig` : Spring Security 6, stateless, CORS, BCrypt-12, `@EnableMethodSecurity`
- **Multi-tenant** :
  - `TenantContext` : ThreadLocal + nettoyage garanti dans finally
  - `TenantFilter` : résolution X-Tenant-ID header (priorité 1) ou sous-domaine
  - `TenantResolver` : extraction du slug depuis le hostname
- **Configuration** :
  - `OpenApiConfig` : Springdoc OpenAPI 2.x avec Bearer JWT
  - `RedisConfig` : 4 caches TTL (tenants 1h, users 15min, roles 1h, blacklisted-tokens 15min)
- **Service** : `AuthService` avec login/refresh (rotation)/logout/register
  - Lockout automatique après 5 tentatives
  - Extraction IP réelle (X-Forwarded-For)
- **AOP** : `AuditAspect` @Around tous les @RestController, persistance @Async non-transactionnelle
- **Exceptions** : `GlobalExceptionHandler` RFC 7807 (AuthException, AccessDenied, Validation, fallback 500)
- **Controller** : `AuthController` — POST /api/v1/auth/{login,refresh,logout,register}
- **application.yml** : configuration complète dev/staging/prod avec propriétés CliniTrak custom
- **Liquibase** :
  - `V1__init.sql` : tables (tenants, users, roles, permissions, user_roles, role_permissions, refresh_tokens, audit_logs), indexes, triggers `updated_at`, contraintes
  - `V2__seed_data.sql` : tenant Saint-Luc, 11 rôles système, 23 permissions, attributions RBAC complètes
- `Dockerfile` multi-stage (builder Maven 3.9 + JRE Alpine 21, user non-root, JVM container-aware)

#### Ajouté — Module stubs (prêts à développer)

- `gateway/pom.xml` : Spring Cloud Gateway + Resilience4j + Redis reactive
- 10 modules stubs avec dépendances communes préconfigurées

#### Ajouté — Frontend Angular 20

- `package.json` : Angular 20, PrimeNG 17.18, Primeflex, Primeicons, Tailwind 3.4
- `tsconfig.json` : strict mode, paths aliases (`@core/*`, `@shared/*`, `@features/*`, `@env/*`)
- `tailwind.config.js` : préfixe `tw-`, palette CliniTrak, dark mode class
- **Core** :
  - `user.model.ts` : interfaces `CurrentUser`, `AuthTokens`, `AuthState`, enum `SystemRole`
  - `auth.store.ts` : store signals (`authState`, `currentUser`, `isAuthenticated`, `hasRole`, `hasAnyRole`, mutateurs)
  - `AuthService` : login/refresh/logout, restauration depuis localStorage, décodage JWT sans librairie
  - `authInterceptor` : Bearer token + retry refresh sur 401 (fonctionnel)
  - `tenantInterceptor` : X-Tenant-ID depuis env ou sous-domaine (fonctionnel)
  - `authGuard` : redirection /auth/login + returnUrl (fonctionnel)
  - `roleGuard` : vérification data.roles (fonctionnel)
- **Layout** :
  - `MainLayoutComponent` : shell flex (sidebar + (topbar + main))
  - `SidebarComponent` : navigation collapsible, filtrage RBAC via signals, avatar initiales
  - `TopbarComponent` : breadcrumb, notification bell, user menu + logout
- **Features** :
  - `LoginComponent` : PrimeNG 17 (InputText, Password, Button, Message), validation réactive, signals
  - `DashboardComponent` : widgets statistiques skeleton par rôle
  - Routes lazy-loaded pour tous les modules (auth, dashboard, studies, ethics, ctc, pharmacy, billing, documents, admin)
- `styles.css` : imports Tailwind + PrimeNG lara-light-blue + overrides PrimeNG + utilitaires CliniTrak
- `app.config.ts` : `ApplicationConfig` standalone, `provideAppInitializer` pour restauration session
- `proxy.conf.json` : proxy `/api` → `http://localhost:8080`

#### Ajouté — DevOps

- `docker-compose.yml` : postgres 16 + redis 7 + minio + clinitrak-auth + clinitrak-gateway
  - Healthchecks sur tous les services
  - Réseau interne isolé `clinitrak-network`
  - Volumes persistants nommés
- `.env.example` : template complet des variables d'environnement
- `.gitignore` : protections (.env, target/, node_modules/, .idea/)
- `scripts/init-db.sql` : script d'initialisation Docker

#### Ajouté — Gouvernance Claude

- `CLAUDE.md` : guide d'orchestration complet (architecture, agents, conventions, état projet)
- `CHANGELOG.md` : ce fichier
- `.claude/agents/backend.md` : sous-agent Spring Boot / Java
- `.claude/agents/frontend.md` : sous-agent Angular / TypeScript
- `.claude/agents/devops.md` : sous-agent Infrastructure / Docker
- `.claude/settings.json` : configuration Claude Code (permissions, hooks)

---

## Convention d'entrée CHANGELOG

Chaque session doit ajouter une entrée avec :
```markdown
## [version] — YYYY-MM-DD

### Session N — Titre de la session

**Agents impliqués** : backend | frontend | devops (préciser lesquels)

#### Ajouté
- ...

#### Modifié
- ...

#### Corrigé
- ...

#### Supprimé
- ...
```
