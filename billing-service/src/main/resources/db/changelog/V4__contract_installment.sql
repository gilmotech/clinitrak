--liquibase formatted sql

--changeset clinitrak:billing-v4
-- ============================================================
-- CliniTrak — Billing Service — V4 : lien facture → échéance de contrat
-- Une échéance du plan de facturation d'un contrat n'est facturée qu'une fois (hors factures annulées).
-- ============================================================
ALTER TABLE invoices ADD COLUMN contract_installment INT;
CREATE UNIQUE INDEX uq_invoices_contract_installment ON invoices(tenant_id, contract_id, contract_installment)
    WHERE contract_installment IS NOT NULL AND deleted_at IS NULL AND status <> 'CANCELLED';
