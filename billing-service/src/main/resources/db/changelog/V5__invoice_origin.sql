--liquibase formatted sql

--changeset clinitrak:billing-v5
-- ============================================================
-- CliniTrak — Billing Service — V5 : origine d'une facture
-- MANUAL (comptabilité), CONTRACT (échéance de contrat CTC), PHARMACY ou ETHICS (brouillon saisi par la pharmacie ou le comité d'éthique).
-- ============================================================
ALTER TABLE invoices ADD COLUMN origin VARCHAR(12) NOT NULL DEFAULT 'MANUAL';
UPDATE invoices SET origin = 'CONTRACT' WHERE contract_id IS NOT NULL;
CREATE INDEX idx_invoices_origin_creator ON invoices(tenant_id, origin, created_by);
