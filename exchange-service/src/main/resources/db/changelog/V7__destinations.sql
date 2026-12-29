--liquibase formatted sql

--changeset clinitrak:exchange-7-destinations
-- Destinations d'échange configurables par tenant (CTC, comité d'éthique, pharmacie, facturation, ...). Le code est stable et
-- unique par tenant ; recipient_roles liste (séparés par des virgules) les rôles internes qui forment la file commune.
CREATE TABLE IF NOT EXISTS exchange_destinations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(255) NOT NULL,
    code VARCHAR(50) NOT NULL,
    label VARCHAR(120) NOT NULL,
    description VARCHAR(500),
    recipient_roles VARCHAR(500) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    created_by VARCHAR(255),
    updated_by VARCHAR(255),
    version BIGINT DEFAULT 0,
    CONSTRAINT uq_exchange_destinations_tenant_code UNIQUE (tenant_id, code)
);

-- La destination d'une demande est désormais le code d'une destination du tenant (CTC et ETHICS_COMMITTEE restent valides).
ALTER TABLE exchange_requests ALTER COLUMN destination TYPE VARCHAR(50);

-- Destinations par défaut des tenants qui ont déjà des demandes (les autres tenants sont provisionnés à leur premier accès).
INSERT INTO exchange_destinations (tenant_id, code, label, description, recipient_roles, active, sort_order)
SELECT t.tenant_id, d.code, d.label, d.description, d.roles, d.active, d.sort_order
FROM (SELECT DISTINCT tenant_id FROM exchange_requests
      WHERE tenant_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') t
CROSS JOIN (VALUES
    ('CTC', 'Centre de recherche clinique (CTC)', 'Demandes traitées par le CTC', 'ROLE_CTC_MANAGER,ROLE_CTC_COORDINATOR', TRUE, 10),
    ('ETHICS_COMMITTEE', 'Comité d''éthique', 'Demandes adressées au comité d''éthique', 'ROLE_CE_SECRETARY,ROLE_CE_COORDINATOR', TRUE, 20),
    ('PHARMACY', 'Pharmacie', 'Demandes adressées à la pharmacie', 'ROLE_PHARMACIST', FALSE, 30),
    ('BILLING', 'Facturation et comptabilité', 'Demandes adressées à la facturation', 'ROLE_CTC_COFI', FALSE, 40)
) AS d(code, label, description, roles, active, sort_order)
ON CONFLICT (tenant_id, code) DO NOTHING;
