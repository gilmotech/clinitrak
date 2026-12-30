--liquibase formatted sql

--changeset clinitrak:billing-v1
-- ============================================================
-- CliniTrak — Billing Service — V1 : factures
-- Numérotation continue par tenant et par année, attribuée à l'émission (un brouillon n'a pas de numéro).
-- ============================================================
CREATE TABLE invoices (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        VARCHAR(64)  NOT NULL,
    invoice_number   VARCHAR(30),
    status           VARCHAR(20)  NOT NULL DEFAULT 'DRAFT',
    customer_name    VARCHAR(255) NOT NULL,
    customer_vat     VARCHAR(30),
    customer_address VARCHAR(500),
    study_id         VARCHAR(64),
    contract_id      VARCHAR(64),
    currency         VARCHAR(3)   NOT NULL DEFAULT 'EUR',
    issue_date       DATE,
    due_date         DATE,
    paid_at          DATE,
    total_excl_vat   NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_vat        NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_incl_vat   NUMERIC(14,2) NOT NULL DEFAULT 0,
    notes            TEXT,
    cancel_reason    VARCHAR(500),
    created_by       VARCHAR(255),
    created_at       TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMP    NOT NULL DEFAULT NOW(),
    deleted_at       TIMESTAMP,
    version_lock     BIGINT       NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX uq_invoices_tenant_number ON invoices(tenant_id, invoice_number) WHERE invoice_number IS NOT NULL;
CREATE INDEX idx_invoices_tenant_status ON invoices(tenant_id, status);
CREATE INDEX idx_invoices_tenant_study ON invoices(tenant_id, study_id);

CREATE TABLE invoice_lines (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id  UUID          NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    position    INT           NOT NULL,
    description VARCHAR(500)  NOT NULL,
    quantity    NUMERIC(12,3) NOT NULL,
    unit_price  NUMERIC(14,2) NOT NULL,
    vat_rate    NUMERIC(5,2)  NOT NULL,
    line_excl   NUMERIC(14,2) NOT NULL,
    line_vat    NUMERIC(14,2) NOT NULL
);
CREATE INDEX idx_invoice_lines_invoice ON invoice_lines(invoice_id);

CREATE TABLE invoice_sequences (
    tenant_id  VARCHAR(64) NOT NULL,
    year       INT         NOT NULL,
    last_value INT         NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, year)
);
