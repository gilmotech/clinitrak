--liquibase formatted sql

--changeset clinitrak:ctc-v3
-- ============================================================
-- CliniTrak — CTC Service — V3 : plan de facturation des contrats financiers
-- Client à facturer, taux de TVA et échéances datées (somme = montant du contrat). Modifiable tant que le contrat est DRAFT.
-- ============================================================
ALTER TABLE ctc_financial_contracts ADD COLUMN billing_customer_name    VARCHAR(255);
ALTER TABLE ctc_financial_contracts ADD COLUMN billing_customer_vat     VARCHAR(30);
ALTER TABLE ctc_financial_contracts ADD COLUMN billing_customer_address VARCHAR(500);
ALTER TABLE ctc_financial_contracts ADD COLUMN billing_vat_rate         NUMERIC(5,2);

CREATE TABLE ctc_contract_installments (
    contract_id UUID          NOT NULL REFERENCES ctc_financial_contracts(id) ON DELETE CASCADE,
    position    INT           NOT NULL,
    label       VARCHAR(255),
    due_date    DATE          NOT NULL,
    amount      NUMERIC(15,2) NOT NULL,
    PRIMARY KEY (contract_id, position)
);
