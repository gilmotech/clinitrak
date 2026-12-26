# Comité d'éthique — réunions, ordre du jour, experts et dossier de séance

Fonctionnement décrit par le métier : le comité gère ses réunions par un **agenda avec ordre du jour** ;
chaque point concerne une **étude** qui, une fois soumise, a reçu un **n° CE** ; en séance on consulte
la **demande initiale avec ses documents** ; les réunions et dossiers sont **liés à des experts du comité**.

Ce document dit ce que le code fait aujourd'hui et ce qui reste ouvert. Vérifié contre le code d'ethics-service
(branche `claude/feat-module-entitlements-95cec1`) ; les migrations V5 et V6 n'ont **pas** été exécutées sur PostgreSQL.

## 1. Ce qui existe

| Besoin | Endpoints | Détail |
|---|---|---|
| Agenda des réunions | `POST/GET/PUT /api/v1/ethics/meetings` | date, heure, type, lieu, notes. Cycle `PLANNED → IN_PROGRESS → COMPLETED` ou `CANCELLED` (`PATCH …/status`) ; `COMPLETED`/`CANCELLED` sont définitifs (409). |
| Ordre du jour | `POST/GET /meetings/{id}/agenda`, `PUT/DELETE /meetings/{id}/agenda/{itemId}` | un point = une étude connue du tenant + **avis optionnel (`reviewId`) qui doit porter sur la même étude** (donc n° CE visible) + rang, type, durée, commentaires. Modification/retrait impossibles si la réunion est terminée. |
| N° CE à la soumission | `POST /reviews` | numéro `AAAA/NNNN` par tenant ; décision initiale `PENDING`. |
| Décision officielle | `PATCH /reviews/{id}/decision` | `APPROVED`, `REJECTED`, `WITHDRAWN` définitifs (409) ; `MORE_INFO_REQUESTED` peut être redécidé. |
| Décision en séance | `PATCH /meetings/{id}/agenda/{itemId}/decision` | consignée **sur le point** (réunion `IN_PROGRESS` ou `COMPLETED`, coordinateur). Elle n'applique pas la décision officielle de l'avis. |
| Membres et experts | `GET/POST/PUT/DELETE /api/v1/ethics/committee/members` | nom, e-mail, spécialité, rôle (`CHAIR`, `MEMBER`, `EXPERT`), compte CliniTrak optionnel (expert externe sans compte possible), actif/inactif. Gestion : coordination. |
| Experts d'un avis | `GET/POST /reviews/{id}/assignments`, `DELETE …/{assignmentId}` | rôles `RAPPORTEUR` (un seul : en désigner un autre remplace le précédent) et `REVIEWER`. `rapporteurName` de l'avis suit le rapporteur. Membre inactif ou déjà affecté : 409. |
| Documents d'un avis | `GET/POST /reviews/{id}/documents`, `DELETE …/{refId}` | **références** vers `document-service` (`documentId`, nature `INITIAL_REQUEST` / `AMENDMENT` / `PROTOCOL` / `OTHER`, titre). Le fichier se dépose et se télécharge via `document-service`. |
| Convocation et présences | `GET/POST /meetings/{id}/participants`, `PATCH …/{memberId}/presence`, `DELETE …/{memberId}` | membres convoqués, présence constatée. Refusé sur réunion terminée. |
| Dossier de séance | `GET /meetings/{id}/dossier` | une réponse : réunion, participants, et pour chaque point : point, avis (n° CE, type, décision), experts affectés, documents. |

Rôles : lecture et écriture courante `CE_SECRETARY`, `CE_COORDINATOR`, `ADMIN_TENANT`, `SUPER_ADMIN` ; gestion des membres et décision en séance : coordination.

## 2. Choix faits sans réponse du métier (à valider)

1. **Un point porte sur une étude, avec l'avis en option.** Sans `reviewId`, le dossier n'affiche ni n° CE ni documents.
2. **Documents = références.** Ethics-service ne vérifie pas que le `documentId` existe et ne contrôle pas qui peut le télécharger : ce droit reste celui de `document-service` (aujourd'hui tout utilisateur authentifié du tenant). Aucun appel inter-services.
3. **Un expert est un membre du comité**, avec ou sans compte. Pas de rôle `ROLE_CE_EXPERT` ni d'accès restreint « seulement mes dossiers » : un expert avec compte voit ce que son rôle existant autorise.
4. **Affectation avant ou pendant** : possible à tout moment tant que le membre est actif ; aucune règle sur la décision de l'avis.
5. **Pas de vote ni de quorum** : seules la présence et la décision du point sont tracées.
6. **Décision du point ≠ décision de l'avis** : la seconde reste une saisie explicite du coordinateur.
7. **Pas de conflit d'intérêts** : aucune déclaration ni vérification (un expert peut être affecté à une étude dont il est investigateur).

## 3. Reste à construire

- Accès restreint des experts externes (invitation, dossier limité à leurs avis) — dépend de la question 3 ci-dessus.
- Déclaration de conflit d'intérêts et blocage de l'affectation.
- Convocation par e-mail aux participants (notification-service).
- Procès-verbal : le champ `minutes_document` existe mais aucun endpoint ni génération.
- Quorum et vote.
- Vérification de l'existence et des droits du document à l'ajout (appel à `document-service`).
- Migration éventuelle des anciens `rapporteurName` en texte vers des membres.
