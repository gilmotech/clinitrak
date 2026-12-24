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


---

## Catalogue de médicaments et préparations

Pour créer un médicament d'étude (ou composer une préparation) à partir d'une liste existante — ex. du NaCl 0,9 % — plutôt que de le ressaisir.

| Méthode | Chemin | Rôles |
|---|---|---|
| GET | `/api/v1/pharmacy/catalog?q=&includeInactive=` | pharmacien, CTC, super-admin |
| POST / PUT | `/api/v1/pharmacy/catalog[/{id}]` | pharmacien |
| DELETE | `/api/v1/pharmacy/catalog/{id}` | pharmacien — **désactive** (jamais supprimé) |
| POST | `/api/v1/pharmacy/catalog/import` (multipart `file`, CSV/XLSX) | pharmacien |
| GET / POST | `/api/v1/pharmacy/drugs/{id}/components` | lecture comme ci-dessus ; ajout pharmacien |
| DELETE | `/api/v1/pharmacy/drugs/{id}/components/{componentId}` | pharmacien |

- **Création d'un médicament** (`POST /drugs`) : nouveau champ optionnel `catalogId`. Nom, DCI, dosage, forme, fabricant et conservation sont repris de l'entrée ; **ce qui est saisi prime**. Nom et forme restent obligatoires (saisis ou repris du catalogue), sinon 400. `DrugResponse.catalogId` indique l'origine.
- **Préparation** : un médicament d'étude peut avoir des composants — une entrée du catalogue (diluant NaCl 0,9 %…) **ou** un autre médicament de la même étude — avec rôle (`ACTIVE`, `DILUENT`, `EXCIPIENT`, `OTHER`), quantité et unité. Un composant ne s'ajoute qu'une fois ; une entrée désactivée ne peut plus être ajoutée.
- **Visibilité** : un tenant voit ses entrées et les entrées partagées (`shared: true`, lecture seule). Trois diluants partagés sont fournis (NaCl 0,9 %, glucose 5 %, eau PPI), `source = MANUAL` : ils ne viennent d'aucune base officielle.
- **Import** : colonnes nom, DCI, code ATC, dosage, forme, fabricant, conservation, nature, identifiant source (optionnel). Une ligne met à jour l'entrée existante de même identifiant source, ou à défaut de même nom + dosage + forme.

### Garder le catalogue à jour — source officielle belge (SAM v2)

**Source retenue : la Source Authentique des Médicaments (SAM v2)**, base de référence des médicaments en Belgique, gérée par l'AFMPS (autorisations, disponibilité), le CBIP/BCFI (groupes pharmacothérapeutiques, clusters DCI), l'INAMI (prix et remboursement), le SPF Économie (prix des non remboursables) et l'APB (matières premières, formules magistrales et autres produits délivrés en pharmacie). Elle est mise à disposition en données ouvertes via la plateforme eHealth ; les données de l'AFMPS y arrivent en temps réel et le SAM-viewer est rafraîchi chaque jour. La présence de l'APB (matières premières, formules magistrales) est ce qui devrait couvrir des produits comme le NaCl en préparation.

**Ce qui est fait.** Le moteur de synchronisation : interface `CatalogSourceConnector` (un connecteur renvoie l'instantané complet de sa source), `CatalogSyncService` (upsert sur `source_id` des entrées partagées `OFFICIAL`, désactivation — jamais suppression — des entrées retirées de la source, réactivation si elles reviennent) et `POST /api/v1/pharmacy/catalog/sync` (`ROLE_SUPER_ADMIN` ou `ROLE_SERVICE_BATCH`). Garde-fous : instantané vide, entrée invalide, identifiant en double, ou désactivation de plus de la moitié des entrées officielles → **409 sans rien écrire** (`force=true` pour passer outre). Sans connecteur déclaré, l'appel renvoie 409 « aucune source officielle configurée ». Testé avec un connecteur factice.

**Ce qui n'est pas fait : le connecteur SAM lui-même.** Il manque, et je n'ai pas deviné le format :
1. **La licence de réutilisation.** L'INAMI fournit un « contrat de licence réutilisateur » de la base SAM, à accepter par l'organisation qui exploite CliniTrak (acte juridique que je ne peux pas faire pour vous).
2. **L'accès aux exports via eHealth** : modalités (compte, certificat, API ou fichier à télécharger), format des exports (documentés dans le « SAM v2 export » d'eHealth) et mapping vers `CatalogItem` (médicaments, matières premières APB, DCI/ATC, formes). Je n'ai pas pu lire cette spécification depuis l'environnement de développement.
3. **La planification** : un appel périodique de `/catalog/sync` par `batch-service` une fois le connecteur écrit (le SAM-viewer étant mis à jour chaque jour, un rythme quotidien ou hebdomadaire suffit).
4. **Le périmètre** : tout SAM, ou seulement matières premières et diluants plus les médicaments utilisés en recherche.

**Classé V2 / à faire** (voir `docs/architecture/modules-roadmap.md`, section « V2 — à faire »). En attendant, l'import CSV/XLSX permet de charger une extraction à la main.
