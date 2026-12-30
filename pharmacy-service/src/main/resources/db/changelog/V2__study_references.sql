-- ============================================================
-- V2 : Référentiel d'études local du module Pharmacie
-- Permet de vendre la Pharmacie sans CTC.
-- ============================================================
CREATE TABLE pharmacy_studies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(255) NOT NULL,
    study_id VARCHAR(255) NOT NULL,
    study_number VARCHAR(100),
    title VARCHAR(1000) NOT NULL,
    acronym VARCHAR(100),
    principal_investigator VARCHAR(255),
    sponsor VARCHAR(255),
    deleted BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by VARCHAR(255),
    last_modified_by VARCHAR(255),
    version BIGINT DEFAULT 0,
    CONSTRAINT uk_pharmacy_study_tenant UNIQUE (tenant_id, study_id)
);

CREATE INDEX idx_pharmacy_studies_tenant ON pharmacy_studies (tenant_id);
COMMENT ON TABLE pharmacy_studies IS 'Référentiel local des études du module Pharmacie (saisie quand le module CTC n''est pas souscrit)';
