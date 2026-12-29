--liquibase formatted sql

--changeset clinitrak:billing-v2
-- ============================================================
-- CliniTrak — Billing Service — V2 : notes de crédit
-- Une note de crédit est un document de type CREDIT_NOTE rattaché à une facture émise ; elle a sa propre
-- numérotation continue (préfixe NC-) par tenant et par année. Les montants sont stockés en positif.
-- ============================================================
ALTER TABLE invoices ADD COLUMN doc_type VARCHAR(12) NOT NULL DEFAULT 'INVOICE';
ALTER TABLE invoices ADD COLUMN credited_invoice_id UUID REFERENCES invoices(id);
CREATE INDEX idx_invoices_credited ON invoices(credited_invoice_id) WHERE credited_invoice_id IS NOT NULL;

ALTER TABLE invoice_sequences ADD COLUMN doc_type VARCHAR(12) NOT NULL DEFAULT 'INVOICE';
ALTER TABLE invoice_sequences DROP CONSTRAINT invoice_sequences_pkey;
ALTER TABLE invoice_sequences ADD PRIMARY KEY (tenant_id, year, doc_type);
