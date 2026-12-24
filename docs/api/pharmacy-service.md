# CliniTrak — API Pharmacy Service

*Port: 8085 | Base URL: /api/v1/pharmacy*

## Authentification
Bearer JWT + X-Tenant-ID header (identique aux autres services)

## Endpoints

### Médicaments

#### GET /api/v1/pharmacy/drugs
Rôles: ROLE_PHARMACIST, ROLE_CTC_MANAGER, ROLE_SUPER_ADMIN
Réponse 200: DrugResponse[]

#### POST /api/v1/pharmacy/drugs
Rôle: ROLE_PHARMACIST
Body: { studyId, drugName, inn?, dosage?, form, manufacturer?, batchNumber?, expiryDate?, storageConditions?, category, randomizationCode? }
Note: randomizationCode chiffré AES-256 avant stockage
Réponse 201: DrugResponse

### Stocks

#### GET /api/v1/pharmacy/stocks
Rôles: ROLE_PHARMACIST, ROLE_CTC_MANAGER, ROLE_SUPER_ADMIN
Réponse 200: StockResponse[]

#### POST /api/v1/pharmacy/stocks/receive
Rôle: ROLE_PHARMACIST
Body: { drugId, studyId, quantity, unit, receivedDate, expiryDate, batchNumber, location? }
Note: status initialisé QUARANTINE
Réponse 201: StockResponse

#### PATCH /api/v1/pharmacy/stocks/{id}/status
Rôle: ROLE_PHARMACIST
Body: { status: StockStatus }
Réponse 200: StockResponse

#### POST /api/v1/pharmacy/stocks/import
Rôle: ROLE_PHARMACIST
Body: multipart/form-data, champ "file" (.csv ou .xlsx)
Format CSV: drugId,quantity,unit,receivedDate(YYYY-MM-DD),expiryDate(YYYY-MM-DD),batchNumber,location
Réponse 200: { imported: number, failed: number, errors: string[] }

### Dispensations

#### GET /api/v1/pharmacy/dispensations
Rôles: ROLE_PHARMACIST, ROLE_SUPER_ADMIN
Réponse 200: DispensationResponse[]

#### POST /api/v1/pharmacy/dispensations
Rôle: ROLE_PHARMACIST
Body: { drugId, studyId, patientCode, dispensationDate, pharmacistId, prescriberId, quantity, prescription?, visitNumber?, notes? }
Note: décrémente automatiquement le stock disponible
Réponse 201: DispensationResponse

#### GET /api/v1/pharmacy/dispensations/patient/{patientCode}
Rôles: ROLE_PHARMACIST, ROLE_SUPER_ADMIN
Réponse 200: DispensationResponse[] (historique complet)

### Dashboard & Alertes

#### GET /api/v1/pharmacy/dashboard
Rôles: ROLE_PHARMACIST, ROLE_SUPER_ADMIN
Réponse 200: { totalDrugs, availableStocks, lowStockCount, expiringIn30Days, pendingDispensations, openUnblindings, urgentAlerts[] }

#### GET /api/v1/pharmacy/alerts
Rôles: ROLE_PHARMACIST, ROLE_CTC_MANAGER, ROLE_SUPER_ADMIN
Réponse 200: { alerts: PharmacyAlert[], criticalCount }
Types: LOW_STOCK (<10 unités), EXPIRY_7 (≤7 jours), EXPIRY_30 (≤30 jours)

#### GET /api/v1/pharmacy/reports/inventory
Rôles: ROLE_PHARMACIST, ROLE_SUPER_ADMIN
Réponse 200: application/pdf — rapport d'inventaire Flying Saucer

### Levée d'aveugle d'urgence

#### POST /api/v1/pharmacy/emergency-unblinding
Rôle: ROLE_PHARMACIST
Body: { studyId, patientCode, requestedBy, reason }
Réponse 201: EmergencyUnblindingResponse (sans treatment)

#### PATCH /api/v1/pharmacy/emergency-unblinding/{id}/approve
Rôle: ROLE_PHARMACIST
Param: ?approvedBy={userId}
Note: révèle le treatment via déchiffrement AES du randomizationCode
Réponse 200: EmergencyUnblindingResponse (avec treatment)

## Enums

- **DrugCategory**: IMP | NIMP | PLACEBO
- **DrugForm**: TABLET | CAPSULE | INJECTION | SOLUTION | CREAM | OTHER
- **StockStatus**: QUARANTINE | AVAILABLE | DISPENSED | RETURNED | DESTROYED
- **DrugRegulatoryStatus**: PENDING | APPROVED | EXPIRED | RECALLED
- **BillingStatus**: DRAFT | SENT | PAID | DISPUTED | CANCELLED
- **AlertType**: LOW_STOCK | EXPIRY_30 | EXPIRY_7 | QUARANTINE

## Fonctionnalités spéciales

### Chiffrement AES-256
Le `randomizationCode` est chiffré AES/ECB/PKCS5Padding avant stockage dans `randomization_code_encrypted`. Clé via `PHARMACY_ENCRYPTION_KEY` (32 bytes).

### Alertes @Scheduled
Batch quotidien 06h00 : stocks faibles (<10 unités) + péremptions J-7/J-30.

### Import CSV/XLSX
Apache POI 5.2.5 — `WorkbookFactory.create(inputStream)` gère .csv et .xlsx.

### PDF inventaire
Flying Saucer + OpenPDF — template HTML Java inline → PDF.

---

## Référentiel d'études (module vendable sans CTC)

Quand le module `CTC` n'est pas souscrit, les études du module Pharmacie se gèrent localement
(table `pharmacy_studies`). Quand `CTC` est actif, l'étude appartient au CTC : aucune saisie ni vérification locale.

| Méthode | Chemin | Description |
|---|---|---|
| POST | `/api/v1/pharmacy/studies` | Crée une étude `{title (obligatoire), studyNumber, acronym, principalInvestigator, sponsor}` → `studyId` généré. 409 si `CTC` est actif |
| GET | `/api/v1/pharmacy/studies` · `/{studyId}` | Liste / détail |
| PUT | `/api/v1/pharmacy/studies/{studyId}` | Modifie une étude |

Sans `CTC`, créer un médicament ou une dispensation avec un `studyId` inconnu renvoie 404.
Rôles : `PHARMACIST`, `CTC_MANAGER`, `SUPER_ADMIN`.


---

## Règles de stock, dispensation et levée d'insu

- **Dispensation** (`POST /dispensations`) : le médicament doit être de l'étude indiquée (400). Les lots `AVAILABLE` non périmés sont consommés par péremption croissante (FEFO) ; un lot vidé passe `DISPENSED`. Si le total disponible est inférieur à la quantité : **409**, rien n'est décrémenté ni créé (avant, la dispensation était enregistrée même sans stock et la quantité plafonnée à 0). `quantity` doit être > 0. Les décrémentations concurrentes sont protégées par le `@Version` de l'entité.
- **Réception / import** : le médicament doit appartenir au tenant courant (avant, `findById` sans tenant permettait de rattacher un lot au médicament d'un autre tenant) ; péremption postérieure à la réception ; étude cohérente avec le médicament ; quantité > 0.
- **Statut d'un lot** (`PATCH /stocks/{id}/status`) : `DISPENSED`, `RETURNED`, `DESTROYED` sont définitifs (409) ; `DISPENSED` ne se pose pas à la main (400) ; un lot périmé ne peut pas passer `AVAILABLE` (409).
- **Levée d'insu** : l'approbateur est l'utilisateur authentifié (le paramètre `approvedBy` est ignoré) ; une demande approuvée ne se ré-approuve pas (409).
- **Tableau de bord** : `expiringIn30Days` ne compte plus les lots déjà périmés, dispensés, détruits ou retournés.

### Limite connue — levée d'insu
`approve` renvoie le premier code de randomisation chiffré des médicaments de l'**étude**, pas celui du **patient** : le modèle ne relie pas un patient à son bras. Tant que cette liaison n'existe pas, la valeur révélée ne doit pas être considérée comme le traitement réel du patient.
