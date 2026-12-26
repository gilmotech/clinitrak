# CliniTrak — API CTC Service

*Port: 8084 | Base URL: /api/v1/ctc*

## Authentification
Bearer JWT + X-Tenant-ID header (identique aux autres services)

## Endpoints

### Guichet (Desk Requests)

#### GET /api/v1/ctc/desk-requests
Rôles: ROLE_CTC_MANAGER, ROLE_STUDY_COORDINATOR, ROLE_SUPER_ADMIN
Réponse 200: array de TrialDeskRequestResponse

#### POST /api/v1/ctc/desk-requests
Rôles: ROLE_CTC_MANAGER, ROLE_STUDY_COORDINATOR
Body: { studyId, deskType, requestorName, requestorEmail, requestorOrganization, requestType, priority, deadline, notes }
Réponse 201: TrialDeskRequestResponse

#### PATCH /api/v1/ctc/desk-requests/{id}/assign
Rôle: ROLE_CTC_MANAGER
Body: { assignedTo, priority, deadline }
Réponse 200: TrialDeskRequestResponse

#### PATCH /api/v1/ctc/desk-requests/{id}/status
Rôles: ROLE_CTC_MANAGER, ROLE_STUDY_COORDINATOR
Body: { status, notes }
Réponse 200: TrialDeskRequestResponse

### Monitoring

#### GET /api/v1/ctc/monitoring-visits
Rôles: ROLE_CTC_MANAGER, ROLE_STUDY_COORDINATOR, ROLE_SUPER_ADMIN
Réponse 200: array de MonitoringVisitResponse

#### POST /api/v1/ctc/monitoring-visits
Rôles: ROLE_CTC_MANAGER, ROLE_STUDY_COORDINATOR
Body: { studyId, visitDate, visitType, monitorName, correctionDeadline }
Réponse 201: MonitoringVisitResponse

### Contrats financiers

#### GET /api/v1/ctc/financial-contracts
Rôles: ROLE_CTC_MANAGER, ROLE_SUPER_ADMIN
Réponse 200: array de FinancialContractResponse

#### POST /api/v1/ctc/financial-contracts
Rôle: ROLE_CTC_MANAGER
Body: { studyId, contractType, contractDate, amount, currency, billingSchedule, paymentTerms }
Réponse 201: FinancialContractResponse

#### PUT /api/v1/ctc/financial-contracts/{id}/billing-plan
Rôles: ROLE_CTC_MANAGER, ROLE_CTC_COFI, ROLE_CTC_PM, ROLE_ADMIN_TENANT, ROLE_SUPER_ADMIN
Body: { customerName, customerVat?, customerAddress?, vatRate, installments: [{ label?, dueDate, amount }] }
Plan de facturation utilisé par le billing-service : client à facturer, taux de TVA (explicite, 0 = exonéré) et échéances datées
(montants hors TVA). Règles : contrat en `DRAFT` seulement (409 sinon) ; somme des échéances = montant du contrat (409) ; échéances
triées par date et numérotées `position` 1..n (référence stable utilisée par les factures). Tant qu'un plan existe, le montant du
contrat ne se modifie plus par `PUT /{id}` (409). `FinancialContractResponse` expose `billingCustomer*`, `billingVatRate`, `installments`.
Réponse 200: FinancialContractResponse

#### PUT /api/v1/ctc/financial-contracts/{id}/billing-plan/amendment
Rôles: ROLE_CTC_MANAGER, ROLE_CTC_COFI, ROLE_CTC_PM, ROLE_ADMIN_TENANT, ROLE_SUPER_ADMIN
Body: { contractAmount?, customerName, customerVat?, customerAddress?, vatRate, reason, installments: [{ position?, label?, dueDate, amount }] }
Avenant au plan d'un contrat **`ACTIVE`** ayant déjà un plan (409 sinon). Le plan complet est renvoyé. ctc-service demande à billing-service
(`GET /api/v1/billing/invoices/contracts/{id}/installments`, JWT de l'appelant transmis) quelles échéances sont déjà facturées
(brouillons et documents non annulés) : celles-ci doivent rester présentes avec le **même `position`, la même date et le même montant**
(409 sinon ; le libellé peut changer). Les autres sont modifiables, supprimables ; une échéance sans `position` est nouvelle et reçoit
le rang suivant le plus grand existant (les rangs ne sont plus forcément contigus ; l'ordre d'affichage suit la date). `contractAmount`
(optionnel) change le montant du contrat ; la somme des échéances doit l'égaler. `reason` est obligatoire et journalisé. Client et TVA
ne valent que pour les échéances à venir : les factures déjà créées ne sont pas modifiées.
Si `BILLING_SERVICE_URL` est renseigné mais que billing-service ne répond pas : **503** (refus plutôt que risque d'écraser une échéance
facturée). Si la variable est vide (billing non déployé) : aucun contrôle, aucune échéance n'est figée.
Réponse 200: FinancialContractResponse

### Statistiques

#### GET /api/v1/ctc/statistics-requests
Rôles: ROLE_CTC_MANAGER, ROLE_STUDY_COORDINATOR, ROLE_SUPER_ADMIN
Réponse 200: array de StatisticsRequestResponse

#### POST /api/v1/ctc/statistics-requests
Rôles: ROLE_CTC_MANAGER, ROLE_STUDY_COORDINATOR
Body: { studyId, requestorName, deadline, analysisType, dataFormat }
Réponse 201: StatisticsRequestResponse

### Qualité

#### GET /api/v1/ctc/quality-events
Rôles: ROLE_CTC_MANAGER, ROLE_SUPER_ADMIN, ROLE_QUALITY_MANAGER
Réponse 200: array de QualityEventResponse

#### POST /api/v1/ctc/quality-events
Rôles: ROLE_CTC_MANAGER, ROLE_QUALITY_MANAGER
Body: { studyId, eventType, eventDate, severity, description }
Réponse 201: QualityEventResponse

### Études promoteur CUSL

#### GET /api/v1/ctc/sponsor-studies
Rôles: ROLE_CTC_MANAGER, ROLE_SUPER_ADMIN
Réponse 200: array de SponsorStudyResponse

#### POST /api/v1/ctc/sponsor-studies
Rôle: ROLE_CTC_MANAGER
Body: { studyId, projectManagerId, budgetTotal }
Réponse 201: SponsorStudyResponse

#### GET /api/v1/ctc/sponsor-studies/export
Rôles: ROLE_CTC_MANAGER, ROLE_SUPER_ADMIN (comme la liste)
Export Excel (.xlsx, feuille « Dossiers CTC ») de tous les dossiers non supprimés du tenant, du plus récent au plus ancien.
Réponse 200: `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `Content-Disposition: attachment; filename="dossiers-ctc.xlsx"`.
Colonnes natives: Étude, Chef de projet, CRA (séparés par `; `), Budget total (EUR), Budget dépensé (EUR), Statut réglementaire (libellé), Créé le.
Colonnes configurables (objectType `CTC_STUDY`): une par champ actif, non système, lisible par l'appelant, ordre `displayOrder`, en-tête = libellé ; un appel groupé `valuesFor` par tranche de 5000 ; cellule vide si absente ; listes jointes par `; ` ; formules neutralisées (`=`, `+`, `-`, `@` préfixés d'une apostrophe) ; champs sensibles non lisibles exclus ; aucune valeur journalisée.
Erreurs: 400 au-delà de 10 000 dossiers, 401, 403

### Cycle de vie des sous-modules (modification, statut, suppression)

Pour `monitoring-visits`, `financial-contracts`, `statistics-requests` et `quality-events` :

| Méthode | Chemin | Rôles | Effet |
|---|---|---|---|
| PUT | `/api/v1/ctc/<ressource>/{id}` | ceux de la création | Remplace les champs éditables (jamais `studyId` ni le statut) |
| PATCH | `/api/v1/ctc/<ressource>/{id}/status` | ceux de la création (+ `ROLE_BIOSTATISTICIAN` pour les demandes statistiques) | Corps `{ "status": "…" }` |
| DELETE | `/api/v1/ctc/<ressource>/{id}` | `ROLE_CTC_MANAGER` | Suppression logique, 204 |

Règles v1 (à confirmer par le métier) :
- toute transition de statut est libre tant que le statut courant n'est pas terminal ; un statut terminal est définitif (**409**) ; un statut identique est accepté sans effet ;
- statuts terminaux : visite `COMPLETED`/`CANCELLED`, contrat `COMPLETED`/`CANCELLED`, événement qualité `CLOSED`/`CANCELLED`, demande statistique `DELIVERED`/`CANCELLED` ;
- modification refusée (**409**) : visite `CANCELLED`, contrat `COMPLETED`/`CANCELLED`, événement `CLOSED`/`CANCELLED`, demande `DELIVERED`/`CANCELLED` (le rapport d'une visite terminée reste éditable) ;
- passer un événement qualité à `CLOSED` renseigne `closureDate` ; une demande statistique à `DELIVERED` renseigne `deliveredDate` ;
- objet absent du tenant courant : 404.

### Dashboard & Timeline

#### GET /api/v1/ctc/dashboard
Rôles: ROLE_CTC_MANAGER, ROLE_SUPER_ADMIN
Réponse 200: CTCDashboardResponse { totalDeskRequests, pendingRequests, plannedVisits, openQualityEvents, criticalEvents, activeContracts, pendingStatistics, sponsorStudies, recentRequests[] }

#### GET /api/v1/ctc/timeline/{studyId}
Rôles: ROLE_CTC_MANAGER, ROLE_STUDY_COORDINATOR, ROLE_SUPER_ADMIN
Réponse 200: StudyTimelineResponse { studyId, events: TimelineEvent[] }
TimelineEvent: { studyId, eventType, title, description, eventDate, severity }

## Enums

### DeskType: ACADEMIC(Académique) | COMMERCIAL(Commercial)
### RequestType: NEW_STUDY | AMENDMENT | EXTENSION | CLOSURE
### RequestStatus: PENDING | ASSIGNED | IN_PROGRESS | COMPLETED | REJECTED
### Priority: LOW | MEDIUM | HIGH | URGENT
### VisitType: INITIATION | ROUTINE | CLOSE_OUT
### VisitStatus: PLANNED | COMPLETED | CANCELLED
### ContractType: CONVENTION | AMENDMENT | SPONSOR
### ContractStatus: DRAFT | ACTIVE | COMPLETED | CANCELLED
### EventType: DEVIATION | SAE | CAPA | AUDIT
### Severity: LOW | MEDIUM | HIGH | CRITICAL
### EventStatus: OPEN | IN_PROGRESS | CLOSED | CANCELLED
### AnalysisType: DESCRIPTIVE | INFERENTIAL | SURVIVAL | LONGITUDINAL
### RegulatoryStatus: IN_PREPARATION | SUBMITTED | APPROVED | ONGOING | COMPLETED
