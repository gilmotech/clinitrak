# Comité d'éthique — réunions, ordre du jour et experts

Fonctionnement attendu (décrit par le métier) : le comité gère ses réunions par un
**agenda avec ordre du jour** ; chaque point concerne une **étude** qui, une fois
soumise, a reçu un **n° CE** ; pendant la réunion on consulte la **demande initiale
avec ses documents** ; les réunions et dossiers sont **liés à des experts du comité**.

Ce document distingue ce que le code fait **aujourd'hui** de ce qui reste **à construire**.
Dernière vérification contre le code : ethics-service, branche `claude/feat-module-entitlements-95cec1`.

## 1. Ce qui existe

| Besoin | État | Détail |
|---|---|---|
| Agenda des réunions | ✅ | `POST/GET/PUT /api/v1/ethics/meetings` : date, heure, type (`MeetingType`), lieu, notes. Liste des réunions à venir et par plage de dates. |
| Cycle de la réunion | ✅ | `PLANNED → IN_PROGRESS → COMPLETED` ou `CANCELLED` (`PATCH /meetings/{id}/status`, coordinateur). `COMPLETED` et `CANCELLED` sont définitifs : statut et modification refusés (409). |
| Ordre du jour | ✅ (partiel) | `POST/GET /meetings/{id}/agenda` : un point = une étude (`studyId`, doit être connue du tenant), un rang (`itemOrder` ≥ 1), un type libre (`itemType`), une durée en minutes, des commentaires. |
| N° CE à la soumission | ✅ | Création d'un avis (`POST /reviews`) : numéro `AAAA/NNNN` généré par tenant (séquence annuelle, verrou pessimiste). Décision initiale `PENDING`. |
| Décision du comité | ✅ | `PATCH /reviews/{id}/decision` : `APPROVED`, `REJECTED`, `MORE_INFO_REQUESTED`, `WITHDRAWN`. `APPROVED`, `REJECTED` et `WITHDRAWN` sont définitifs (409) ; `MORE_INFO_REQUESTED` peut recevoir une nouvelle décision. |
| Rapporteur | ⚠️ texte libre | `rapporteurName` sur l'avis : un nom saisi à la main, pas une personne du comité. |
| Rapports annuels, courriers | ✅ | Rapports annuels avec rappels J-60/J-30/J-0 ; génération de courriers PDF à partir de modèles. |

## 2. Ce qui est à construire

| Besoin métier | Écart constaté dans le code |
|---|---|
| Lien point d'ordre du jour ↔ **avis / n° CE** | Un point référence seulement l'étude (`studyId`), pas l'avis. Si une étude a plusieurs avis (initial, amendement, rapport), on ne sait pas lequel est examiné ; le n° CE n'est pas affiché dans l'ordre du jour. |
| Consulter la **demande initiale avec ses documents** en réunion | Aucun lien avis ↔ documents. `document-service` (GED MinIO) existe mais ethics-service ne l'appelle pas ; aucun endpoint « dossier de la séance ». |
| **Experts du comité** | Aucune entité ni API : pas de liste des membres/experts, pas de spécialité, pas d'affectation d'un expert à un avis ou à une réunion. `rapporteurName` est un simple texte. |
| Convocation, présences, quorum | Les colonnes `attendees` (texte), `agenda` (texte) et `minutes_document` existent sur la réunion mais **aucun endpoint ne les renseigne**. |
| Décision prise **par point d'ordre du jour** | La colonne `decision` existe sur le point mais l'API de création ne la reçoit pas et aucun endpoint ne la met à jour ; la décision se saisit sur l'avis, sans lien avec la séance. |
| Ordre du jour : modifier, réordonner, retirer un point | Seulement création et lecture. |
| Procès-verbal | Champ de chemin sans endpoint ni génération. |
| Séparation « module » | Les réunions font partie du module `ETHICS` ; si le comité doit pouvoir s'acheter à part (ex. option « gestion des experts »), il faut décider du découpage dans le catalogue. |

## 3. Questions métier à trancher avant de construire

1. Un point d'ordre du jour porte-t-il sur **un avis** (n° CE) ou sur une étude entière ?
2. Les « documents de la demande initiale » sont-ils déposés dans CliniTrak (GED) ou référencés ailleurs ? Qui peut les voir (experts externes au tenant ?).
3. Un **expert** est-il un utilisateur CliniTrak (compte, rôle dédié) ou une personne externe invitée (comme le portail `exchange-service`) ? A-t-il des déclarations de conflit d'intérêts à gérer ?
4. L'affectation expert ↔ avis se fait-elle avant la réunion (rapporteur désigné) ou en séance ?
5. Le quorum et le vote sont-ils à tracer, ou seulement la décision finale ?

## 4. Proposition de découpage (à valider)

1. Entité `CommitteeMember` (expert) + rôle `ROLE_CE_EXPERT`, affectation `ReviewAssignment` (avis ↔ expert, rôle rapporteur / relecteur).
2. `MeetingAgendaItem.reviewId` (lien vers l'avis) + décision par point + endpoints de modification/retrait.
3. Dossier de séance : liste des documents de l'avis via `document-service`, accessible aux seuls participants.
4. Présences et procès-verbal (génération PDF sur le modèle existant des courriers).
