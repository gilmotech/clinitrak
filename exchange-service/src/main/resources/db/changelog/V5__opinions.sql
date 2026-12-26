--liquibase formatted sql

--changeset clinitrak:exchange-5-opinions
-- Auteur de l'attribution (le responsable CTC qui transmet la demande au CE), pour le prévenir d'un avis.
ALTER TABLE exchange_requests ADD COLUMN IF NOT EXISTS assigned_by UUID;
ALTER TABLE exchange_requests ADD COLUMN IF NOT EXISTS assigned_by_name VARCHAR(200);

-- Avis officiels du comité d'éthique sur une demande. Table en ajout seul : un nouvel avis s'ajoute à l'historique,
-- aucune ligne n'est modifiée ni supprimée par l'application.
CREATE TABLE IF NOT EXISTS exchange_request_opinions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL REFERENCES exchange_requests(id),
    tenant_id VARCHAR(255) NOT NULL,
    author_id UUID NOT NULL,
    author_name VARCHAR(200),
    verdict VARCHAR(30) NOT NULL,
    comment VARCHAR(4000) NOT NULL,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    created_by VARCHAR(255),
    updated_by VARCHAR(255),
    version BIGINT DEFAULT 0,
    CONSTRAINT chk_exchange_opinion_verdict CHECK (verdict IN ('FAVORABLE', 'UNFAVORABLE', 'COMPLEMENT_REQUIRED'))
);
CREATE INDEX IF NOT EXISTS idx_exchange_opinions_request ON exchange_request_opinions (request_id, created_at);
