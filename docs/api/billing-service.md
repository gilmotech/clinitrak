# Billing Service (port 8087)

Facturation d'un établissement (tenant) : factures à un client (promoteur, sponsor…), liées optionnellement à une étude
et à un contrat CTC. Module vendable `BILLING` (contrôlé au gateway sur `/api/v1/billing/**`). Base : `clinitrak_billing`.

**Périmètre de cette première version : factures manuelles.** Pas de génération automatique depuis les contrats CTC,
pas de PDF, pas d'envoi par e-mail, pas de note de crédit, pas d'export comptable (voir « À faire »).

## Droits

`ROLE_CTC_COFI`, `ROLE_CTC_PM`, `ROLE_ADMIN_TENANT`, `ROLE_SUPER_ADMIN` (lecture et écriture). Toutes les données sont
bornées au tenant du JWT : une facture d'un autre tenant répond 404, une requête sans tenant 403.

## Endpoints (`/api/v1/billing/invoices`)

| Méthode | Chemin | Effet |
|---|---|---|
| GET | `/` | Recherche paginée (`status`, `studyId`, taille de page ≤ 100) |
| GET | `/overdue-count` | Nombre de factures émises en retard |
| GET | `/{id}` | Détail (lignes, totaux, indicateur `overdue`) |
| POST | `/` | Crée un **brouillon** (201) |
| PUT | `/{id}` | Remplace le contenu d'un brouillon |
| DELETE | `/{id}` | Supprime un brouillon (suppression logique) |
| POST | `/{id}/issue` | Émet : numéro attribué, facture figée. Corps facultatif `{ "date": "AAAA-MM-JJ" }` |
| POST | `/{id}/pay` | Marque payée (date facultative) |
| POST | `/{id}/cancel` | Annule ; `{ "reason": "…" }` obligatoire |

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

## À faire / limites

- Génération des factures depuis `FinancialContract.billingSchedule` (CTC) et lien retour ; job `MonthlyBillingJob` (batch) reste désactivé.
- Notes de crédit (aujourd'hui : annulation seulement), PDF de facture, envoi par e-mail, rappels de paiement.
- Mentions légales belges (communication structurée, coordonnées du vendeur, régimes de TVA particuliers) : à cadrer avec la comptabilité.
- Export comptable ; tests d'intégration sur PostgreSQL (non exécutés : pas de Docker) ; la migration `V1__init_billing.sql` n'a jamais tourné.
- Frontend : module billing à écrire.
