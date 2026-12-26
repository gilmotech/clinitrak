-- ============================================================
-- V3 : Référentiel d'études local du module Éthique
-- Permet de vendre le module Éthique sans CTC / study-service.
-- study_id = identifiant utilisé par les autres tables (UUID CTC si l'étude vient du CTC).
-- ============================================================
CREATE TABLE ethics_studies (
    id                      UUID         NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    tenant_id               UUID         NOT NULL,
    study_id                UUID         NOT NULL,
    study_number            VARCHAR(100),
    title                   VARCHAR(1000) NOT NULL,
    acronym                 VARCHAR(100),
    principal_investigator  VARCHAR(255),
    sponsor                 VARCHAR(255),
    source                  VARCHAR(20)  NOT NULL DEFAULT 'MANUAL',
    created_at              TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    created_by              VARCHAR(255),
    updated_by              VARCHAR(255),
    deleted                 BOOLEAN      NOT NULL DEFAULT FALSE,
    version                 BIGINT,
    CONSTRAINT uk_ethics_study_tenant UNIQUE (tenant_id, study_id),
    CONSTRAINT chk_ethics_study_source CHECK (source IN ('MANUAL', 'CTC'))
);

CREATE INDEX idx_ethics_studies_tenant ON ethics_studies (tenant_id);

COMMENT ON TABLE  ethics_studies        IS 'Référentiel local des études du module Éthique (saisie manuelle ou copie issue du CTC)';
COMMENT ON COLUMN ethics_studies.source IS 'MANUAL = saisie dans le module ; CTC = copie lue dans study-service';

CREATE TRIGGER update_ethics_studies_updated_at
    BEFORE UPDATE ON ethics_studies
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
